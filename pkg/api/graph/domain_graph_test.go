package graph

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func TestGetCardsUaDomainGraphReturnsNoContentWhenProducerIsNotReady(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(db, nil, config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(ownerID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/domain", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusNoContent, rec.Body.String())
	}
	if rec.Body.Len() != 0 {
		t.Fatalf("body len = %d, want 0", rec.Body.Len())
	}
}

func TestGetCardsUaDomainGraphKeepsProjectAuthorization(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	otherID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(db, nil, config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(otherID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/domain", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
}

func TestBuildCardsUaDomainGraphDerivesDomainFlowSteps(t *testing.T) {
	project := &models.Project{
		Name:        "Code Scalpel",
		Description: "Semantic code graph",
		Language:    "Go",
	}
	graph := &GraphResponse{
		GraphVersion: "graph-v1",
		Nodes: []GraphNode{
			{
				ID:   "pkg:internal/rag",
				Type: "Package",
				Name: "internal/rag",
				Properties: map[string]any{
					"package": "internal/rag",
				},
			},
			{
				ID:   "file:internal/rag/context.go",
				Type: "File",
				Name: "context.go",
				Properties: map[string]any{
					"file": "internal/rag/context.go",
					"loc":  120,
				},
			},
			{
				ID:   "method:internal/rag.ContextAssembler.Analyze",
				Type: "Method",
				Name: "Analyze",
				Properties: map[string]any{
					"file": "internal/rag/context.go",
					"loc":  "58",
				},
			},
			{
				ID:   "pkg:pkg/graph",
				Type: "Package",
				Name: "pkg/graph",
				Properties: map[string]any{
					"package": "pkg/graph",
				},
			},
			{
				ID:   "file:pkg/graph/query.go",
				Type: "File",
				Name: "query.go",
				Properties: map[string]any{
					"file": "pkg/graph/query.go",
					"loc":  80,
				},
			},
			{
				ID:   "func:pkg/graph.Query",
				Type: "Function",
				Name: "Query",
				Properties: map[string]any{
					"file": "pkg/graph/query.go",
				},
			},
		},
		Edges: []neo4j.Edge{
			{Source: "pkg:internal/rag", Target: "file:internal/rag/context.go", Type: "CONTAINS"},
			{Source: "file:internal/rag/context.go", Target: "method:internal/rag.ContextAssembler.Analyze", Type: "DECLARES"},
			{Source: "pkg:pkg/graph", Target: "file:pkg/graph/query.go", Type: "CONTAINS"},
			{Source: "file:pkg/graph/query.go", Target: "func:pkg/graph.Query", Type: "DECLARES"},
			{Source: "method:internal/rag.ContextAssembler.Analyze", Target: "func:pkg/graph.Query", Type: "CALLS"},
			{Source: "method:internal/rag.ContextAssembler.Analyze", Target: "missing", Type: "CALLS"},
		},
	}

	out := BuildCardsUaDomainGraph(project, graph)
	if out.Kind != "domain" {
		t.Fatalf("kind = %q, want domain", out.Kind)
	}
	if out.Project.Name != "Code Scalpel" {
		t.Fatalf("project name = %q", out.Project.Name)
	}
	if got, want := len(out.Nodes), 6; got != want {
		t.Fatalf("nodes len = %d, want %d: %#v", got, want, out.Nodes)
	}

	nodesByID := map[string]CardsUaDomainNode{}
	for _, node := range out.Nodes {
		nodesByID[node.ID] = node
		if node.Summary == "" {
			t.Fatalf("node %s has empty summary", node.ID)
		}
	}
	if nodesByID["domain:internal-rag"].Type != "domain" {
		t.Fatalf("internal domain node = %#v", nodesByID["domain:internal-rag"])
	}
	if nodesByID["flow:pkg:internal/rag"].Type != "flow" {
		t.Fatalf("rag flow node = %#v", nodesByID["flow:pkg:internal/rag"])
	}
	if nodesByID["step:file:internal/rag/context.go"].Type != "step" {
		t.Fatalf("rag step node = %#v", nodesByID["step:file:internal/rag/context.go"])
	}
	if nodesByID["step:file:internal/rag/context.go"].FilePath != "internal/rag/context.go" {
		t.Fatalf("step file path = %q", nodesByID["step:file:internal/rag/context.go"].FilePath)
	}

	edgeTypes := map[string]int{}
	hasCrossDomain := false
	for _, edge := range out.Edges {
		edgeTypes[edge.Type]++
		if edge.Type == "cross_domain" && edge.Source == "domain:internal-rag" && edge.Target == "domain:pkg-graph" {
			hasCrossDomain = true
		}
		if _, ok := nodesByID[edge.Source]; !ok {
			t.Fatalf("edge has missing source: %#v", edge)
		}
		if _, ok := nodesByID[edge.Target]; !ok {
			t.Fatalf("edge has missing target: %#v", edge)
		}
	}
	if edgeTypes["contains_flow"] != 2 || edgeTypes["flow_step"] != 2 {
		t.Fatalf("edge type counts = %#v, want contains_flow=2 flow_step=2", edgeTypes)
	}
	if !hasCrossDomain {
		t.Fatalf("expected cross_domain edge from internal/rag to pkg/graph, got %#v", out.Edges)
	}
	if len(out.Layers) != 2 {
		t.Fatalf("layers = %#v, want two domain layers", out.Layers)
	}
	if len(out.Tour) == 0 {
		t.Fatalf("expected domain tour steps")
	}
	if _, err := json.Marshal(out); err != nil {
		t.Fatalf("marshal UA domain graph: %v", err)
	}
}
