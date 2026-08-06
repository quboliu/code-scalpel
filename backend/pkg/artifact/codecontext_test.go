package artifact

import (
	"context"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestBuildSeedQueries(t *testing.T) {
	e := ProjectEvidence{
		HotFunctions: []HotspotEvidence{
			{Name: "Analyze"}, {Name: "Collect"}, {Name: "Build"}, {Name: "Run"}, {Name: "Extra"}, // 仅前 4
		},
		HotPackages: []HotspotEvidence{
			{Name: "golang"}, {Name: "neo4j"}, {Name: "rag"}, {Name: "skip"}, // 仅前 3
		},
		Complexity: []ComplexityEvidence{
			{Name: "Analyze"}, {Name: "ComputeLayout"}, {Name: "skip2"}, // 仅前 2，Analyze 去重
		},
	}
	got := buildSeedQueries(e)
	want := []string{"Analyze", "Collect", "Build", "Run", "golang", "neo4j", "rag", "ComputeLayout"}
	if strings.Join(got, ",") != strings.Join(want, ",") {
		t.Fatalf("buildSeedQueries = %v\nwant %v", got, want)
	}
}

func TestBuildSeedQueries_QualifiedFallback(t *testing.T) {
	e := ProjectEvidence{HotFunctions: []HotspotEvidence{{Name: "", QualifiedName: "pkg.(T).M"}}}
	got := buildSeedQueries(e)
	if len(got) != 1 || got[0] != "pkg.(T).M" {
		t.Fatalf("expected QualifiedName fallback, got %v", got)
	}
}

func TestRetrieveSourceContext_NilProvider(t *testing.T) {
	h := &ProfileHandler{}
	got, meta := h.retrieveSourceContext(context.Background(), uuid.Nil, ProjectEvidence{HotFunctions: []HotspotEvidence{{Name: "X"}}})
	if got != "" {
		t.Fatalf("expected empty context with nil provider, got %q", got)
	}
	if meta["enabled"] != false {
		t.Fatalf("expected enabled=false, got %v", meta["enabled"])
	}
}
