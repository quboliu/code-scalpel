package golang

import (
	"context"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// writeFixture writes a multi-package Go module under dir and returns dir.
func writeCrossPkgFixture(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()

	files := map[string]string{
		"go.mod": "module example.com/ground\n\ngo 1.21\n",

		// package b: the callee package — exposes plain func, method, interface
		// + impls, and generic type/func.
		"pkgb/b.go": `package pkgb

// PlainB is a plain cross-package function callee.
func PlainB() int { return 42 }

// Worker has a pointer-receiver method.
type Worker struct{ N int }

func (w *Worker) Do() int { return w.N }

// Greeter is an interface with two cross-package implementations.
type Greeter interface{ Greet() string }

type EnglishGreeter struct{}

func (EnglishGreeter) Greet() string { return "hello" }

type FrenchGreeter struct{}

func (FrenchGreeter) Greet() string { return "bonjour" }

// Box is a generic struct with a method.
type Box[T any] struct{ V T }

func (b *Box[T]) Get() T { return b.V }

// MapVals is a generic free function.
func MapVals[T any](s []T) int { return len(s) }
`,

		// package a: the caller package — imports b and exercises each call kind.
		"pkga/a.go": `package pkga

import "example.com/ground/pkgb"

// CallPlain calls a plain cross-package function.
func CallPlain() int { return pkgb.PlainB() }

// CallMethod calls a pointer-receiver method cross-package.
func CallMethod() int {
	w := &pkgb.Worker{N: 7}
	return w.Do()
}

// CallInterface dispatches through a cross-package interface (CHA → all impls).
func CallInterface(g pkgb.Greeter) string { return g.Greet() }

// CallGenericMethod calls a method on an instantiated generic type cross-package.
func CallGenericMethod() int {
	b := &pkgb.Box[int]{V: 9}
	return b.Get()
}

// CallGenericFunc calls a generic free function cross-package.
func CallGenericFunc() int { return pkgb.MapVals([]int{1, 2, 3}) }
`,

		// main: makes the call sites reachable + provides a concrete Greeter.
		"main.go": `package main

import "example.com/ground/pkga"
import "example.com/ground/pkgb"

func main() {
	pkga.CallPlain()
	pkga.CallMethod()
	pkga.CallInterface(pkgb.EnglishGreeter{})
	pkga.CallInterface(pkgb.FrenchGreeter{})
	pkga.CallGenericMethod()
	pkga.CallGenericFunc()
}
`,
	}

	for rel, content := range files {
		full := filepath.Join(dir, rel)
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(full, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

// callEdge is a resolved CALLS edge with caller/callee qn + file presence.
type callEdge struct {
	srcQN, dstQN     string
	srcFile, dstFile string
	srcPkg, dstPkg   string
}

func (e callEdge) renderable() bool { return e.srcFile != "" && e.dstFile != "" }

// TestCrossPkgCallCoverage is the decisive ground-truth test: every cross-package
// call kind must produce a CALLS edge whose BOTH ends carry a file location
// (i.e. is renderable). It prints a full report so the audit can read magnitudes.
func TestCrossPkgCallCoverage(t *testing.T) {
	dir := writeCrossPkgFixture(t)

	a := NewSSAAnalyzer()
	res, err := a.Analyze(context.Background(), dir)
	if err != nil {
		t.Fatalf("Analyze failed: %v", err)
	}

	// Build node index: id -> node.
	byID := make(map[string]*irv1.Node, len(res.Nodes))
	for _, n := range res.Nodes {
		byID[n.Id] = n
	}
	fileOf := func(id string) string {
		n := byID[id]
		if n == nil || n.Location == nil {
			return ""
		}
		return n.Location.FilePath
	}
	qnOf := func(id string) string {
		n := byID[id]
		if n == nil {
			return "<missing:" + id + ">"
		}
		return n.QualifiedName
	}
	// Derive a coarse "package" from the node id (func:PKG.Name / method:PKG.T.M).
	pkgOf := func(id string) string {
		n := byID[id]
		if n == nil {
			return ""
		}
		// QualifiedName for funcs is PKG.Name; for methods (T).M (no pkg).
		// Fall back to file dir as package discriminator.
		f := fileOf(id)
		if f != "" {
			return filepath.Dir(f)
		}
		return n.QualifiedName
	}

	var edges []callEdge
	for _, e := range res.Edges {
		if e.Type != irv1.EdgeType_EDGE_TYPE_CALLS {
			continue
		}
		edges = append(edges, callEdge{
			srcQN:   qnOf(e.SourceId),
			dstQN:   qnOf(e.TargetId),
			srcFile: fileOf(e.SourceId),
			dstFile: fileOf(e.TargetId),
			srcPkg:  pkgOf(e.SourceId),
			dstPkg:  pkgOf(e.TargetId),
		})
	}

	// Classify.
	var crossPkg, crossRenderable, crossNonRenderable int
	var samples []string
	var brokenGenerics []string
	for _, e := range edges {
		// Heuristic: cross-package if both ends have a file and dirs differ,
		// OR src has file but dst is a stub (dst file empty) — the latter is the
		// suspected loss case we want to surface.
		srcIsFixture := strings.Contains(e.srcFile, "/pkga/") || strings.Contains(e.srcFile, "/pkgb/") || strings.HasSuffix(e.srcFile, "/main.go")
		if !srcIsFixture {
			continue
		}
		// Only consider edges originating in pkga (the caller package) for the
		// cross-package matrix to keep the report focused.
		if !strings.Contains(e.srcFile, "/pkga/") {
			continue
		}
		crossPkg++
		if e.renderable() {
			crossRenderable++
		} else {
			crossNonRenderable++
		}
		line := e.srcQN + " @" + short(e.srcFile) + "  -->  " + e.dstQN + " @" + short(e.dstFile)
		samples = append(samples, line)
		if e.dstFile == "" && (strings.Contains(e.dstQN, "Box") || strings.Contains(e.dstQN, "Get") || strings.Contains(e.dstQN, "MapVals")) {
			brokenGenerics = append(brokenGenerics, line)
		}
	}

	sort.Strings(samples)
	t.Logf("=== cross-package CALLS originating in pkga ===")
	t.Logf("total=%d renderable=%d non-renderable=%d", crossPkg, crossRenderable, crossNonRenderable)
	for _, s := range samples {
		t.Logf("  %s", s)
	}
	if len(brokenGenerics) > 0 {
		t.Logf("--- generic-related edges with EMPTY callee file (suspected loss) ---")
		for _, s := range brokenGenerics {
			t.Logf("  %s", s)
		}
	}

	// Assertions per call kind. Helper: does a renderable edge exist whose
	// caller QN contains callerSub and callee QN contains calleeSub?
	hasRenderable := func(callerSub, calleeSub string) bool {
		for _, e := range edges {
			if !e.renderable() {
				continue
			}
			if strings.Contains(e.srcQN, callerSub) && strings.Contains(e.dstQN, calleeSub) {
				return true
			}
		}
		return false
	}
	// Same but ignoring file presence (edge exists at all).
	hasAny := func(callerSub, calleeSub string) bool {
		for _, e := range edges {
			if strings.Contains(e.srcQN, callerSub) && strings.Contains(e.dstQN, calleeSub) {
				return true
			}
		}
		return false
	}

	check := func(name, callerSub, calleeSub string) {
		any := hasAny(callerSub, calleeSub)
		rend := hasRenderable(callerSub, calleeSub)
		t.Logf("[%s] edge-exists=%v renderable=%v", name, any, rend)
		if !any {
			t.Errorf("%s: NO CALLS edge at all (caller~%q callee~%q)", name, callerSub, calleeSub)
			return
		}
		if !rend {
			t.Errorf("%s: edge exists but NOT renderable (callee missing file) caller~%q callee~%q", name, callerSub, calleeSub)
		}
	}

	check("plain-func", "CallPlain", "pkgb.PlainB")
	check("method", "CallMethod", "Worker).Do")
	check("interface-dispatch-en", "CallInterface", "EnglishGreeter).Greet")
	check("interface-dispatch-fr", "CallInterface", "FrenchGreeter).Greet")
	check("generic-method", "CallGenericMethod", "Box")
	check("generic-func", "CallGenericFunc", "MapVals")
}

// short trims the temp-dir prefix for readable logs.
func short(p string) string {
	if p == "" {
		return "<no-file>"
	}
	if i := strings.LastIndex(p, "/ground/"); i >= 0 {
		return p[i+len("/ground/"):]
	}
	if i := strings.Index(p, "/pkg"); i >= 0 {
		return p[i:]
	}
	return p
}

// TestRepoCallCoverageReport runs the analyzer on this repository itself and
// reports cross-package CALLS coverage (audit measurement, not a hard gate).
func TestRepoCallCoverageReport(t *testing.T) {
	if testing.Short() {
		t.Skip("repo-wide audit measurement; skipped in -short")
	}
	wd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	projectRoot := filepath.Join(wd, "..", "..", "..")
	if _, err := os.Stat(filepath.Join(projectRoot, "go.mod")); err != nil {
		t.Skipf("cannot find project root from %s", wd)
	}
	const modulePath = "github.com/quboliu/code-scalpel/backend"

	a := NewSSAAnalyzer()
	res, err := a.Analyze(context.Background(), projectRoot)
	if err != nil {
		t.Fatalf("Analyze failed: %v", err)
	}

	byID := make(map[string]*irv1.Node, len(res.Nodes))
	for _, n := range res.Nodes {
		byID[n.Id] = n
	}
	fileOf := func(id string) string {
		n := byID[id]
		if n == nil || n.Location == nil {
			return ""
		}
		return n.Location.FilePath
	}

	var total, srcHasFile, renderable, crossPkgRenderable int
	var srcFileCalleeNoFile int
	var bucketInternalMissing, bucketGenericLeftover, bucketEmptyPkg, bucketExternal int
	// internal-missing sub-buckets
	var imInit, imDollar, imBracket, imClean int
	cleanSamples := map[string]int{}
	type pair struct{ s, t string }
	dupCheck := map[pair]int{}
	distinctRenderable := map[pair]bool{}
	distinctCrossPkg := map[pair]bool{}
	var crossSamples []string

	for _, e := range res.Edges {
		if e.Type != irv1.EdgeType_EDGE_TYPE_CALLS {
			continue
		}
		total++
		sf := fileOf(e.SourceId)
		df := fileOf(e.TargetId)
		dupCheck[pair{e.SourceId, e.TargetId}]++
		if sf != "" {
			srcHasFile++
		}
		if sf != "" && df != "" {
			renderable++
			distinctRenderable[pair{e.SourceId, e.TargetId}] = true
			if filepath.Dir(sf) != filepath.Dir(df) {
				crossPkgRenderable++
				distinctCrossPkg[pair{e.SourceId, e.TargetId}] = true
				if len(crossSamples) < 12 {
					sn := byID[e.SourceId]
					dn := byID[e.TargetId]
					crossSamples = append(crossSamples, sn.QualifiedName+"  @"+trim(sf)+"  -->  "+dn.QualifiedName+"  @"+trim(df))
				}
			}
		}
		if sf != "" && df == "" {
			srcFileCalleeNoFile++
			tn := byID[e.TargetId]
			tid := e.TargetId
			switch {
			case strings.Contains(tid, modulePath):
				bucketInternalMissing++
				qn := ""
				if tn != nil {
					qn = tn.QualifiedName
				}
				switch {
				case strings.Contains(tid, ".init") || strings.HasSuffix(qn, ".init") || strings.Contains(qn, ".init#"):
					imInit++
				case strings.Contains(tid, "$") || strings.Contains(qn, "$"):
					imDollar++
				case strings.Contains(tid, "[") || strings.Contains(qn, "["):
					imBracket++
				default:
					imClean++
					if len(cleanSamples) < 4000 {
						cleanSamples[tid]++
					}
				}
			case tn != nil && strings.Contains(tn.QualifiedName, "["):
				bucketGenericLeftover++
			case strings.HasPrefix(tid, "method:.") || strings.HasPrefix(tid, "func:."):
				bucketEmptyPkg++
			default:
				bucketExternal++
			}
		}
	}

	// Count duplicate (src,tgt) CALLS edges (>1 occurrence).
	dupPairs, dupExtra := 0, 0
	for _, c := range dupCheck {
		if c > 1 {
			dupPairs++
			dupExtra += c - 1
		}
	}

	t.Logf("=== repo CALLS coverage ===")
	t.Logf("total CALLS               : %d", total)
	t.Logf("src has file              : %d", srcHasFile)
	t.Logf("renderable (both files)   : %d  (distinct src,tgt pairs: %d)", renderable, len(distinctRenderable))
	t.Logf("  of which cross-package  : %d  (distinct src,tgt pairs: %d)", crossPkgRenderable, len(distinctCrossPkg))
	t.Logf("src-file & callee NO file : %d", srcFileCalleeNoFile)
	t.Logf("  bucket internal-missing : %d  (internal callee id has module path, no file)", bucketInternalMissing)
	t.Logf("    im sub: init=%d  dollar($1/$thunk/$bound)=%d  bracket=%d  CLEAN=%d", imInit, imDollar, imBracket, imClean)
	t.Logf("  bucket generic-leftover : %d  (callee QN still has '[')", bucketGenericLeftover)
	t.Logf("  bucket empty-pkg/wrapper: %d  (id method:./func:.)", bucketEmptyPkg)
	t.Logf("  bucket external (OK)    : %d", bucketExternal)
	t.Logf("duplicate (src,tgt) pairs : %d  (extra edges: %d)", dupPairs, dupExtra)
	t.Logf("--- sample cross-package renderable edges ---")
	for _, s := range crossSamples {
		t.Logf("  %s", s)
	}
	// Print top CLEAN internal-missing callee ids (the suspicious true-loss set).
	type kv struct {
		k string
		v int
	}
	var clean []kv
	for k, v := range cleanSamples {
		clean = append(clean, kv{k, v})
	}
	sort.Slice(clean, func(i, j int) bool { return clean[i].v > clean[j].v })
	t.Logf("--- top CLEAN internal-missing callee ids (distinct=%d) ---", len(clean))
	for i, c := range clean {
		if i >= 30 {
			break
		}
		t.Logf("  x%-4d %s", c.v, c.k)
	}
}

func trim(p string) string {
	const m = "code-scalpel/"
	if i := strings.LastIndex(p, m); i >= 0 {
		return p[i+len(m):]
	}
	return p
}
