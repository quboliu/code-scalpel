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
