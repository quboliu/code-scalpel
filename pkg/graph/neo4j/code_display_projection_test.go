package neo4j

import (
	"testing"
)

func projectionSym(id, file string, loc, startLine int, exported bool) projectedSymbol {
	return projectedSymbol{
		node:      Node{ID: id, Type: "Function", Name: id, Properties: map[string]any{"file": file}},
		id:        id,
		name:      id,
		file:      file,
		startLine: startLine,
		loc:       loc,
		exported:  exported,
	}
}

func selectedIDs(p *CodeDisplayProjection) map[string]bool {
	out := map[string]bool{}
	for id := range p.SelectionReason {
		out[id] = true
	}
	return out
}

// TestAssembleCodeProjectionFullWhenUnderBudget locks the default path: under the
// total budget every anchored symbol is returned (reason "all"), displayDegree is
// computed only from edges whose both endpoints are anchored, and dangling edges to
// non-anchored targets are dropped from both degree and the returned relations.
func TestAssembleCodeProjectionFullWhenUnderBudget(t *testing.T) {
	raw := rawCodeProjection{
		packages:       []Node{{ID: "pkg:a", Type: "Package"}},
		files:          []Node{{ID: "file:a", Type: "File", Properties: map[string]any{"file": "a/x.go"}}},
		fileByPath:     map[string]string{"a/x.go": "file:a"},
		filePackage:    map[string]string{"file:a": "pkg:a"},
		internalPkgIDs: map[string]bool{"pkg:a": true},
		symbols: []projectedSymbol{
			projectionSym("s1", "a/x.go", 10, 1, false),
			projectionSym("s2", "a/x.go", 10, 2, false),
		},
		relations: []RelEdge{
			{SrcID: "s1", DstID: "s2", RelType: "CALLS"},
			{SrcID: "s1", DstID: "external", RelType: "CALLS"}, // dst not anchored -> ignored
		},
	}

	p := assembleCodeDisplayProjection(raw, DefaultCodeDisplayBudget())

	if p.Truncated {
		t.Fatalf("expected not truncated")
	}
	sel := selectedIDs(p)
	if !sel["s1"] || !sel["s2"] {
		t.Fatalf("both symbols should be selected, got %#v", sel)
	}
	if p.SelectionReason["s1"] != codeSelectionAll || p.SelectionReason["s2"] != codeSelectionAll {
		t.Fatalf("reasons = %#v, want all/all", p.SelectionReason)
	}
	if got, want := len(p.Nodes), 4; got != want { // 1 pkg + 1 file + 2 symbols
		t.Fatalf("nodes = %d, want %d", got, want)
	}
	if got := len(p.RelationEdges); got != 1 {
		t.Fatalf("returned relations = %d, want 1 (external dropped)", got)
	}
	if p.DisplayDegree["s1"] != 1 || p.DisplayDegree["s2"] != 1 {
		t.Fatalf("displayDegree = %#v, want s1=1 s2=1 (external edge excluded)", p.DisplayDegree)
	}
	if p.SymbolPackage["s1"] != "pkg:a" || p.SymbolFile["s1"] != "file:a" {
		t.Fatalf("membership s1 wrong: pkg=%q file=%q", p.SymbolPackage["s1"], p.SymbolFile["s1"])
	}
	if c := p.RoleTotals["symbol"]; c.Available != 2 || c.Returned != 2 {
		t.Fatalf("symbol totals = %#v", c)
	}
	if c := p.EdgeTotals["CALLS"]; c.Available != 1 || c.Returned != 1 {
		t.Fatalf("CALLS totals = %#v, want {1,1}", c)
	}
}

// TestAssembleCodeProjectionSamplesWhenOverBudget locks the bounded-projection path:
// over the total budget, packages are trimmed to MaxSymbolsPerPackage by
// (exported, displayDegree, ...), exported symbols are boosted (entrypoint), the
// per-package floor is package_min, returned relations are induced on the selected
// set, and role/edge totals honestly report available vs returned.
func TestAssembleCodeProjectionSamplesWhenOverBudget(t *testing.T) {
	raw := rawCodeProjection{
		packages:       []Node{{ID: "pkg:a", Type: "Package"}},
		files:          []Node{{ID: "file:a", Type: "File", Properties: map[string]any{"file": "a/x.go"}}},
		fileByPath:     map[string]string{"a/x.go": "file:a"},
		filePackage:    map[string]string{"file:a": "pkg:a"},
		internalPkgIDs: map[string]bool{"pkg:a": true},
		symbols: []projectedSymbol{
			projectionSym("s1", "a/x.go", 10, 1, false), // degree 2
			projectionSym("s2", "a/x.go", 10, 2, false), // degree 1
			projectionSym("s3", "a/x.go", 10, 3, true),  // exported, degree 0 -> boosted
			projectionSym("s4", "a/x.go", 10, 4, false), // degree 1
		},
		relations: []RelEdge{
			{SrcID: "s1", DstID: "s2", RelType: "CALLS"},
			{SrcID: "s1", DstID: "s4", RelType: "CALLS"},
		},
	}
	budget := CodeDisplayBudget{MaxSymbolsTotal: 2, MaxSymbolsPerPackage: 2, MinSymbolsPerPackage: 1, PolicyVersion: "test"}

	p := assembleCodeDisplayProjection(raw, budget)

	if !p.Truncated {
		t.Fatalf("expected truncated")
	}
	sel := selectedIDs(p)
	if !sel["s3"] || !sel["s1"] {
		t.Fatalf("expected s3 (exported boost) + s1 (highest degree) selected, got %#v", sel)
	}
	if sel["s2"] || sel["s4"] {
		t.Fatalf("s2/s4 should be trimmed, got %#v", sel)
	}
	if p.SelectionReason["s3"] != codeSelectionEntrypoint {
		t.Fatalf("s3 reason = %q, want entrypoint", p.SelectionReason["s3"])
	}
	if p.SelectionReason["s1"] != codeSelectionPackageMin {
		t.Fatalf("s1 reason = %q, want package_min", p.SelectionReason["s1"])
	}
	if got := len(p.RelationEdges); got != 0 {
		t.Fatalf("returned relations = %d, want 0 (s2/s4 trimmed)", got)
	}
	if c := p.RoleTotals["symbol"]; c.Available != 4 || c.Returned != 2 {
		t.Fatalf("symbol totals = %#v, want {4,2}", c)
	}
	if c := p.EdgeTotals["CALLS"]; c.Available != 2 || c.Returned != 0 {
		t.Fatalf("CALLS totals = %#v, want {2,0}", c)
	}
}

// TestFileByPathIndexFallsBackToNameForJoern locks the language-agnostic File path
// resolution (root cause #1). Go/TS File nodes carry the full path in `file`, so the
// basename in `name` is never indexed (no pollution); joern File nodes (rust/cpp/c/
// python) leave file/file_path/path empty and carry the full path in `name`, which must
// still resolve so symbol.file can anchor.
func TestFileByPathIndexFallsBackToNameForJoern(t *testing.T) {
	files := []Node{
		// Go shape: full path in file, basename in name.
		{ID: "file:go", Properties: map[string]any{"file": "/tmp/job/source/pkg/agent/agent.go", "name": "agent.go"}},
		// joern shape: file empty, full path in name.
		{ID: "file:rust", Properties: map[string]any{"file": "", "name": "tokio/benches/copy.rs"}},
	}
	idx := fileByPathIndex(files)
	if idx["/tmp/job/source/pkg/agent/agent.go"] != "file:go" {
		t.Fatalf("go file not indexed by full path: %#v", idx)
	}
	if idx["tokio/benches/copy.rs"] != "file:rust" {
		t.Fatalf("joern file not indexed by name-carried path: %#v", idx)
	}
	// Go basename must NOT become a key (file is non-empty, so name is never reached) —
	// otherwise distinct Go files sharing a basename would collide.
	if _, ok := idx["agent.go"]; ok {
		t.Fatalf("go basename leaked into path index: %#v", idx)
	}
}

// TestCodeSamplingGroupKey locks the language-agnostic sampling bucket key (root cause
// #2a): real package wins; package-less-but-anchored symbols bucket by their file's
// directory; still-unanchored symbols (java: no File node) stay in the "" bucket.
func TestCodeSamplingGroupKey(t *testing.T) {
	symbolPackage := map[string]string{"withpkg": "pkg:x"}
	symbolFile := map[string]string{"withpkg": "file:1", "anchored": "file:2"}

	if got := codeSamplingGroupKey(symbolPackage, symbolFile, projectionSym("withpkg", "proj/d/x.rs", 1, 1, false)); got != "pkg:x" {
		t.Fatalf("withpkg key = %q, want pkg:x", got)
	}
	if got := codeSamplingGroupKey(symbolPackage, symbolFile, projectionSym("anchored", "proj/dir/y.rs", 1, 1, false)); got != "proj/dir" {
		t.Fatalf("anchored key = %q, want proj/dir (path.Dir of file)", got)
	}
	if got := codeSamplingGroupKey(symbolPackage, symbolFile, projectionSym("orphan", "<includes>", 1, 1, false)); got != "" {
		t.Fatalf("unanchored key = %q, want empty", got)
	}
}

// TestAssembleCodeProjectionAnchorsJoernShapeByDirectory locks both fixes end-to-end on
// a joern shape: File nodes carry the path in name (not file), there are NO Package
// nodes (no Package-CONTAINS-File), yet every symbol still anchors to its file, and
// over-budget sampling buckets symbols by directory instead of collapsing the whole
// language into one "" bucket truncated to MaxSymbolsPerPackage.
func TestAssembleCodeProjectionAnchorsJoernShapeByDirectory(t *testing.T) {
	files := []Node{
		{ID: "file:a", Type: "File", Properties: map[string]any{"name": "proj/dirA/a.rs"}},
		{ID: "file:b", Type: "File", Properties: map[string]any{"name": "proj/dirB/b.rs"}},
	}
	raw := rawCodeProjection{
		files:          files,
		fileByPath:     fileByPathIndex(files), // exercises the name fallback
		filePackage:    map[string]string{},    // joern: no Package-CONTAINS-File
		internalPkgIDs: map[string]bool{},
		symbols: []projectedSymbol{
			projectionSym("a1", "proj/dirA/a.rs", 10, 1, false),
			projectionSym("a2", "proj/dirA/a.rs", 10, 2, false),
			projectionSym("b1", "proj/dirB/b.rs", 10, 1, false),
			projectionSym("b2", "proj/dirB/b.rs", 10, 2, false),
		},
	}

	// Anchoring works with zero Package nodes.
	full := assembleCodeDisplayProjection(raw, DefaultCodeDisplayBudget())
	for _, id := range []string{"a1", "a2", "b1", "b2"} {
		if full.SymbolFile[id] == "" {
			t.Fatalf("symbol %s did not anchor to a file (name-carried path): %#v", id, full.SymbolFile)
		}
	}
	if full.SymbolFile["a1"] != "file:a" || full.SymbolFile["b1"] != "file:b" {
		t.Fatalf("wrong anchoring: %#v", full.SymbolFile)
	}

	// Over budget: directory bucketing keeps a representative from BOTH directories.
	// Without the fix all four collapse into one "" bucket and only one survives.
	budget := CodeDisplayBudget{MaxSymbolsTotal: 3, MaxSymbolsPerPackage: 1, MinSymbolsPerPackage: 0, PolicyVersion: "test"}
	sampled := assembleCodeDisplayProjection(raw, budget)
	if !sampled.Truncated {
		t.Fatalf("expected truncated")
	}
	dirs := map[string]bool{}
	for id := range sampled.SelectionReason {
		switch id {
		case "a1", "a2":
			dirs["dirA"] = true
		case "b1", "b2":
			dirs["dirB"] = true
		}
	}
	if !dirs["dirA"] || !dirs["dirB"] {
		t.Fatalf("directory bucketing failed: selected symbols span %#v, want both dirA and dirB", dirs)
	}
	if got := sampled.RoleTotals["symbol"].Returned; got != 2 {
		t.Fatalf("returned symbols = %d, want 2 (one per directory bucket)", got)
	}
}

// TestAssembleCodeProjectionAggregatesInternalImports locks the IMPORTS aggregation:
// only internal->internal package imports become PackageImports (counted, deduped);
// internal->external are dropped from edges but still counted in ImportAvailable.
func TestAssembleCodeProjectionAggregatesInternalImports(t *testing.T) {
	raw := rawCodeProjection{
		packages:       []Node{{ID: "pkg:a", Type: "Package"}, {ID: "pkg:b", Type: "Package"}},
		fileByPath:     map[string]string{},
		filePackage:    map[string]string{},
		internalPkgIDs: map[string]bool{"pkg:a": true, "pkg:b": true},
		imports: []rawImport{
			{src: "pkg:a", dst: "pkg:b"},   // internal
			{src: "pkg:a", dst: "pkg:ext"}, // external -> dropped from edges
			{src: "pkg:a", dst: "pkg:b"},   // duplicate internal -> count 2
		},
	}

	p := assembleCodeDisplayProjection(raw, DefaultCodeDisplayBudget())

	if got := len(p.PackageImports); got != 1 {
		t.Fatalf("packageImports = %d, want 1: %#v", got, p.PackageImports)
	}
	dep := p.PackageImports[0]
	if dep.SourceID != "pkg:a" || dep.TargetID != "pkg:b" || dep.Count != 2 {
		t.Fatalf("dependency = %#v, want pkg:a->pkg:b count 2", dep)
	}
	if p.ImportAvailable != 3 {
		t.Fatalf("ImportAvailable = %d, want 3 (incl external)", p.ImportAvailable)
	}
}

// TestAssembleCodeProjectionKeepsInheritanceAndOverrideEdges locks task 202606202145:
// EXTENDS (class/trait inheritance) and OVERRIDES (method override) flow through the
// projection alongside CALLS — both into RelationEdges and into the EdgeTotals diagnostics
// — so native CodeGraph no longer silently drops inheritance/override. The dangling EXTENDS
// to a non-anchored target is excluded from both (parity with the CALLS path), and the
// pre-existing CALLS counting must not regress.
func TestAssembleCodeProjectionKeepsInheritanceAndOverrideEdges(t *testing.T) {
	raw := rawCodeProjection{
		packages:       []Node{{ID: "pkg:a", Type: "Package"}},
		files:          []Node{{ID: "file:a", Type: "File", Properties: map[string]any{"file": "a/x.go"}}},
		fileByPath:     map[string]string{"a/x.go": "file:a"},
		filePackage:    map[string]string{"file:a": "pkg:a"},
		internalPkgIDs: map[string]bool{"pkg:a": true},
		symbols: []projectedSymbol{
			projectionSym("Base", "a/x.go", 10, 1, false),
			projectionSym("Derived", "a/x.go", 10, 2, false),
			projectionSym("Base.run", "a/x.go", 5, 3, false),
			projectionSym("Derived.run", "a/x.go", 5, 4, false),
		},
		relations: []RelEdge{
			{SrcID: "Derived", DstID: "Base", RelType: "EXTENDS"},
			{SrcID: "Derived.run", DstID: "Base.run", RelType: "OVERRIDES"},
			{SrcID: "Derived.run", DstID: "Base.run", RelType: "CALLS"}, // pre-existing path: no regression
			{SrcID: "Derived", DstID: "external", RelType: "EXTENDS"},   // dst not anchored -> dropped
		},
	}

	p := assembleCodeDisplayProjection(raw, DefaultCodeDisplayBudget())

	byType := map[string]int{}
	for _, e := range p.RelationEdges {
		byType[e.RelType]++
	}
	if byType["EXTENDS"] != 1 || byType["OVERRIDES"] != 1 || byType["CALLS"] != 1 {
		t.Fatalf("RelationEdges by type = %#v, want EXTENDS=1 OVERRIDES=1 CALLS=1 (dangling EXTENDS dropped)", byType)
	}

	// EdgeTotals must honestly report the new types (target-anchored edges only).
	if c := p.EdgeTotals["EXTENDS"]; c.Available != 1 || c.Returned != 1 {
		t.Fatalf("EXTENDS totals = %#v, want {1,1} (dangling external edge not counted)", c)
	}
	if c := p.EdgeTotals["OVERRIDES"]; c.Available != 1 || c.Returned != 1 {
		t.Fatalf("OVERRIDES totals = %#v, want {1,1}", c)
	}
	// Existing 4-type path is unchanged.
	if c := p.EdgeTotals["CALLS"]; c.Available != 1 || c.Returned != 1 {
		t.Fatalf("CALLS totals = %#v, want {1,1}", c)
	}
	for _, relType := range []string{"RETURNS", "IMPLEMENTS", "EMBEDS"} {
		if c := p.EdgeTotals[relType]; c.Available != 0 || c.Returned != 0 {
			t.Fatalf("%s totals = %#v, want {0,0}", relType, c)
		}
	}
}
