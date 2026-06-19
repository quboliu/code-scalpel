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

func TestGetCardsUaKnowledgeGraphReturnsNoContentWhenProducerIsNotReady(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(db, nil, config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(ownerID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/knowledge", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusNoContent, rec.Body.String())
	}
	if rec.Body.Len() != 0 {
		t.Fatalf("body len = %d, want 0", rec.Body.Len())
	}
}

func TestGetCardsUaKnowledgeGraphKeepsProjectAuthorization(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	otherID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(db, nil, config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(otherID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/knowledge", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
}

func TestBuildCardsUaKnowledgeGraphDerivesUaShapeFromGraphResponse(t *testing.T) {
	project := &models.Project{
		Name:        "Code Scalpel",
		Description: "Semantic code graph",
		Language:    "Go",
	}
	graph := &GraphResponse{
		GraphVersion:  "graph-v1",
		LayoutVersion: "layout-v1",
		Nodes: []GraphNode{
			{
				ID:   "pkg:rag",
				Type: "Package",
				Name: "pkg/rag",
				Properties: map[string]any{
					"qualified_name": "github.com/example/pkg/rag",
				},
			},
			{
				ID:   "file:rag/context.go",
				Type: "File",
				Name: "context.go",
				Properties: map[string]any{
					"file":       "pkg/rag/context.go",
					"start_line": 1,
					"end_line":   120,
				},
			},
			{
				ID:   "func:ContextAssembler.Analyze",
				Type: "Method",
				Name: "Analyze",
				Properties: map[string]any{
					"file":           "pkg/rag/context.go",
					"start_line":     "31",
					"end_line":       "88",
					"loc":            "58",
					"package":        "pkg/rag",
					"qualified_name": "pkg/rag.ContextAssembler.Analyze",
				},
			},
		},
		Edges: []neo4j.Edge{
			{
				Source:     "file:rag/context.go",
				Target:     "pkg:rag",
				Type:       "CONTAINS",
				Properties: map[string]any{"confidence": 1.0},
			},
			{
				Source:     "func:ContextAssembler.Analyze",
				Target:     "file:rag/context.go",
				Type:       "CALLS",
				Properties: map[string]any{"weight": "0.8"},
			},
			{
				Source: "func:ContextAssembler.Analyze",
				Target: "missing",
				Type:   "CALLS",
			},
			{
				Source: "pkg:rag",
				Target: "pkg:rag",
				Type:   "REFERENCES",
			},
		},
	}

	out := BuildCardsUaKnowledgeGraph(project, graph)
	if out.Kind != "knowledge" {
		t.Fatalf("kind = %q, want knowledge", out.Kind)
	}
	if out.Project.Name != "Code Scalpel" {
		t.Fatalf("project name = %q", out.Project.Name)
	}
	if len(out.Project.Languages) != 1 || out.Project.Languages[0] != "go" {
		t.Fatalf("languages = %#v, want [go]", out.Project.Languages)
	}
	if got, want := len(out.Nodes), 3; got != want {
		t.Fatalf("nodes len = %d, want %d", got, want)
	}
	if got, want := len(out.Edges), 2; got != want {
		t.Fatalf("edges len = %d, want %d", got, want)
	}

	nodesByID := map[string]CardsUaKnowledgeNode{}
	for _, node := range out.Nodes {
		nodesByID[node.ID] = node
		if node.Summary == "" {
			t.Fatalf("node %s has empty summary", node.ID)
		}
	}
	if nodesByID["pkg:rag"].Type != "topic" {
		t.Fatalf("package type = %q, want topic", nodesByID["pkg:rag"].Type)
	}
	if nodesByID["file:rag/context.go"].Type != "article" {
		t.Fatalf("file type = %q, want article", nodesByID["file:rag/context.go"].Type)
	}
	method := nodesByID["func:ContextAssembler.Analyze"]
	if method.Type != "entity" {
		t.Fatalf("method type = %q, want entity", method.Type)
	}
	if method.Complexity != "moderate" {
		t.Fatalf("method complexity = %q, want moderate", method.Complexity)
	}
	if len(method.LineRange) != 2 || method.LineRange[0] != 31 || method.LineRange[1] != 88 {
		t.Fatalf("method line range = %#v, want [31 88]", method.LineRange)
	}

	edgesByType := map[string]CardsUaKnowledgeEdge{}
	for _, edge := range out.Edges {
		edgesByType[edge.Type] = edge
	}
	if _, ok := edgesByType["categorized_under"]; !ok {
		t.Fatalf("expected categorized_under edge, got %#v", out.Edges)
	}
	if mentions := edgesByType["mentions"]; mentions.Weight != 0.8 {
		t.Fatalf("mentions weight = %v, want 0.8", mentions.Weight)
	}
	if len(out.Layers) != 1 || len(out.Layers[0].NodeIDs) != 3 {
		t.Fatalf("layers = %#v", out.Layers)
	}
	if len(out.Tour) != 1 || len(out.Tour[0].NodeIDs) == 0 {
		t.Fatalf("tour = %#v", out.Tour)
	}
	if _, err := json.Marshal(out); err != nil {
		t.Fatalf("marshal UA knowledge graph: %v", err)
	}
}
