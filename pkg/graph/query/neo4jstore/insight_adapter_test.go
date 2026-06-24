package neo4jstore

import (
	"testing"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestMapGraphInsightsPreservesFields(t *testing.T) {
	got := mapGraphInsights(&neo4jclient.GraphInsights{
		Summary: neo4jclient.GraphInsightsSummary{
			Packages:   1,
			Functions:  2,
			Methods:    3,
			Calls:      4,
			References: 5,
			Reads:      6,
			Writes:     7,
		},
		HotLibraries: []neo4jclient.HotspotItem{{
			ID:            "lib:gin",
			Name:          "gin",
			QualifiedName: "github.com/gin-gonic/gin",
			File:          "go.mod",
			NodeType:      "Library",
			EntityCount:   8,
			IncomingCalls: 9,
			OutgoingCalls: 10,
			References:    11,
			Score:         12,
		}},
		HotPackages:       []neo4jclient.HotspotItem{{Name: "pkg/api", Score: 13}},
		HotFiles:          []neo4jclient.HotspotItem{{Name: "service.go", Score: 14}},
		HotFunctions:      []neo4jclient.HotspotItem{{ID: "fn1", Name: "Run", Score: 15}},
		CrossPackageCalls: []neo4jclient.CallPairItem{{Source: "pkg/api", Target: "pkg/graph", Calls: 16, Score: 17}},
		EntryFunctions:    []neo4jclient.HotspotItem{{ID: "entry", Name: "main", Score: 18}},
		CyclicPackages:    []neo4jclient.CycleItem{{Left: "pkg/a", Right: "pkg/b", CallsLeft: 19, CallsRight: 20, Score: 21}},
	})

	if got == nil {
		t.Fatal("result is nil, want mapped insights")
	}
	if got.Summary.Packages != 1 || got.Summary.Functions != 2 ||
		got.Summary.Methods != 3 || got.Summary.Calls != 4 ||
		got.Summary.References != 5 || got.Summary.Reads != 6 ||
		got.Summary.Writes != 7 {
		t.Fatalf("summary = %+v, want all fields preserved", got.Summary)
	}
	if len(got.HotLibraries) != 1 {
		t.Fatalf("hot libraries len = %d, want 1", len(got.HotLibraries))
	}
	hot := got.HotLibraries[0]
	if hot.ID != "lib:gin" || hot.Name != "gin" ||
		hot.QualifiedName != "github.com/gin-gonic/gin" ||
		hot.File != "go.mod" || hot.NodeType != "Library" ||
		hot.EntityCount != 8 || hot.IncomingCalls != 9 ||
		hot.OutgoingCalls != 10 || hot.References != 11 || hot.Score != 12 {
		t.Fatalf("hot library = %+v, want all fields preserved", hot)
	}
	if got.HotPackages[0].Score != 13 || got.HotFiles[0].Score != 14 ||
		got.HotFunctions[0].Score != 15 || got.EntryFunctions[0].Score != 18 {
		t.Fatalf("hotspot groups = %+v/%+v/%+v/%+v, want scores preserved", got.HotPackages, got.HotFiles, got.HotFunctions, got.EntryFunctions)
	}
	pair := got.CrossPackageCalls[0]
	if pair.Source != "pkg/api" || pair.Target != "pkg/graph" || pair.Calls != 16 || pair.Score != 17 {
		t.Fatalf("call pair = %+v, want all fields preserved", pair)
	}
	cycle := got.CyclicPackages[0]
	if cycle.Left != "pkg/a" || cycle.Right != "pkg/b" ||
		cycle.CallsLeft != 19 || cycle.CallsRight != 20 || cycle.Score != 21 {
		t.Fatalf("cycle = %+v, want all fields preserved", cycle)
	}
}

func TestMapInsightSelectorPreservesFields(t *testing.T) {
	got := mapInsightSelector(query.InsightSelector{
		Kind:   "cross_package",
		ID:     "edge1",
		Key:    "pkg/api",
		Target: "pkg/graph",
	})

	if got.Kind != "cross_package" || got.ID != "edge1" ||
		got.Key != "pkg/api" || got.Target != "pkg/graph" {
		t.Fatalf("selector = %+v, want all fields preserved", got)
	}
}

func TestMapInsightDrilldownPreservesFields(t *testing.T) {
	got := mapInsightDrilldown(&neo4jclient.InsightDrilldown{
		Kind:     "function",
		Title:    "Run",
		Subtitle: "Function call view",
		Outgoing: []neo4jclient.DrilldownLink{{
			ID:            "next",
			Name:          "Next",
			QualifiedName: "pkg.Next",
			File:          "pkg/next.go",
			NodeType:      "Function",
			Calls:         2,
		}},
		Incoming: []neo4jclient.DrilldownLink{{
			ID:            "prev",
			Name:          "Prev",
			QualifiedName: "pkg.Prev",
			File:          "pkg/prev.go",
			NodeType:      "Function",
			Calls:         1,
		}},
	})

	if got == nil {
		t.Fatal("result is nil, want mapped drilldown")
	}
	if got.Kind != "function" || got.Title != "Run" || got.Subtitle != "Function call view" {
		t.Fatalf("drilldown header = %+v, want all fields preserved", got)
	}
	if len(got.Outgoing) != 1 || len(got.Incoming) != 1 {
		t.Fatalf("links = outgoing %d incoming %d, want one each", len(got.Outgoing), len(got.Incoming))
	}
	out := got.Outgoing[0]
	if out.ID != "next" || out.Name != "Next" || out.QualifiedName != "pkg.Next" ||
		out.File != "pkg/next.go" || out.NodeType != "Function" || out.Calls != 2 {
		t.Fatalf("outgoing = %+v, want all fields preserved", out)
	}
	in := got.Incoming[0]
	if in.ID != "prev" || in.Name != "Prev" || in.QualifiedName != "pkg.Prev" ||
		in.File != "pkg/prev.go" || in.NodeType != "Function" || in.Calls != 1 {
		t.Fatalf("incoming = %+v, want all fields preserved", in)
	}
}
