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

func TestGetCardsUaCodeGraphReturnsNoContentWhenProducerIsNotReady(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(db, nil, config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(ownerID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/code", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusNoContent, rec.Body.String())
	}
	if rec.Body.Len() != 0 {
		t.Fatalf("body len = %d, want 0", rec.Body.Len())
	}
}

func TestGetCardsUaCodeGraphKeepsProjectAuthorization(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	otherID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(db, nil, config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(otherID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/code", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
}

func TestBuildCardsUaCodeGraphDerivesPackageFileSymbolRoles(t *testing.T) {
	project := &models.Project{
		Name:        "Code Scalpel",
		Description: "Semantic code graph",
		Language:    "Go",
	}
	graph := &GraphResponse{
		GraphVersion: "graph-v1",
		Nodes: []GraphNode{
			{ID: "pkg:internal/rag", Type: "Package", Name: "internal/rag", Properties: map[string]any{"package": "internal/rag"}},
			{ID: "file:internal/rag/context.go", Type: "File", Name: "context.go", Properties: map[string]any{"file": "internal/rag/context.go", "loc": 120}},
			{ID: "method:internal/rag.Analyze", Type: "Method", Name: "Analyze", Properties: map[string]any{"file": "internal/rag/context.go", "loc": "58"}},
			{ID: "pkg:pkg/graph", Type: "Package", Name: "pkg/graph", Properties: map[string]any{"package": "pkg/graph"}},
			{ID: "file:pkg/graph/query.go", Type: "File", Name: "query.go", Properties: map[string]any{"file": "pkg/graph/query.go", "loc": 80}},
			{ID: "func:pkg/graph.Query", Type: "Function", Name: "Query", Properties: map[string]any{"file": "pkg/graph/query.go"}},
		},
		Edges: []neo4j.Edge{
			{Source: "pkg:internal/rag", Target: "file:internal/rag/context.go", Type: "CONTAINS"},
			{Source: "file:internal/rag/context.go", Target: "method:internal/rag.Analyze", Type: "DECLARES"},
			{Source: "pkg:pkg/graph", Target: "file:pkg/graph/query.go", Type: "CONTAINS"},
			{Source: "file:pkg/graph/query.go", Target: "func:pkg/graph.Query", Type: "DECLARES"},
			{Source: "method:internal/rag.Analyze", Target: "func:pkg/graph.Query", Type: "CALLS"},
			{Source: "method:internal/rag.Analyze", Target: "missing", Type: "CALLS"},
		},
	}

	out := BuildCardsUaCodeGraph(project, graph)
	if out.Kind != "code" {
		t.Fatalf("kind = %q, want code", out.Kind)
	}
	if out.Project.Name != "Code Scalpel" {
		t.Fatalf("project name = %q", out.Project.Name)
	}
	if got, want := len(out.Nodes), 6; got != want {
		t.Fatalf("nodes len = %d, want %d: %#v", got, want, out.Nodes)
	}

	nodesByID := map[string]CardsUaCodeNode{}
	for _, node := range out.Nodes {
		nodesByID[node.ID] = node
		if node.Summary == "" {
			t.Fatalf("node %s has empty summary", node.ID)
		}
		if node.CodeMeta["role"] == nil {
			t.Fatalf("node %s missing codeMeta.role", node.ID)
		}
		if node.CodeMeta["sourceId"] != node.ID {
			t.Fatalf("node %s sourceId = %v, want %s", node.ID, node.CodeMeta["sourceId"], node.ID)
		}
	}

	pkg := nodesByID["pkg:internal/rag"]
	if pkg.CodeMeta["role"] != "package" || pkg.Type != "module" {
		t.Fatalf("package node = %#v", pkg)
	}
	file := nodesByID["file:internal/rag/context.go"]
	if file.CodeMeta["role"] != "file" || file.Type != "file" {
		t.Fatalf("file node = %#v", file)
	}
	if file.CodeMeta["packageId"] != "pkg:internal/rag" {
		t.Fatalf("file packageId = %v, want pkg:internal/rag", file.CodeMeta["packageId"])
	}
	symbol := nodesByID["method:internal/rag.Analyze"]
	if symbol.CodeMeta["role"] != "symbol" {
		t.Fatalf("symbol node = %#v", symbol)
	}
	if symbol.CodeMeta["fileId"] != "file:internal/rag/context.go" {
		t.Fatalf("symbol fileId = %v", symbol.CodeMeta["fileId"])
	}
	if symbol.CodeMeta["packageId"] != "pkg:internal/rag" {
		t.Fatalf("symbol packageId = %v", symbol.CodeMeta["packageId"])
	}
	if symbol.CodeMeta["originalType"] != "Method" {
		t.Fatalf("symbol originalType = %v, want Method", symbol.CodeMeta["originalType"])
	}

	// Containment edges are not emitted (hierarchy lives on CodeMeta);
	// the dangling CALLS to "missing" is dropped; only the symbol->symbol
	// CALLS survives as a "calls" edge.
	if got, want := len(out.Edges), 1; got != want {
		t.Fatalf("edges len = %d, want %d: %#v", got, want, out.Edges)
	}
	callEdge := out.Edges[0]
	if callEdge.Type != "calls" || callEdge.Source != "method:internal/rag.Analyze" || callEdge.Target != "func:pkg/graph.Query" {
		t.Fatalf("call edge = %#v", callEdge)
	}
	if callEdge.Weight < 0 || callEdge.Weight > 1 {
		t.Fatalf("call edge weight = %v, want [0,1]", callEdge.Weight)
	}
	if callEdge.Direction != "forward" {
		t.Fatalf("call edge direction = %q", callEdge.Direction)
	}

	if len(out.Layers) != 2 {
		t.Fatalf("layers = %#v, want two package layers", out.Layers)
	}
	if len(out.Tour) == 0 {
		t.Fatalf("expected code tour steps")
	}
	if _, err := json.Marshal(out); err != nil {
		t.Fatalf("marshal UA code graph: %v", err)
	}
}
