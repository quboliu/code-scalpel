package graph

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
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
	// packageId is the normalized repo-relative path (derived from member file
	// paths), not the raw "pkg:..." node id; node.ID itself is untouched.
	if pkg.CodeMeta["packageId"] != "internal/rag" {
		t.Fatalf("package packageId = %v, want internal/rag", pkg.CodeMeta["packageId"])
	}
	file := nodesByID["file:internal/rag/context.go"]
	if file.CodeMeta["role"] != "file" || file.Type != "file" {
		t.Fatalf("file node = %#v", file)
	}
	if file.CodeMeta["packageId"] != "internal/rag" {
		t.Fatalf("file packageId = %v, want internal/rag", file.CodeMeta["packageId"])
	}
	symbol := nodesByID["method:internal/rag.Analyze"]
	if symbol.CodeMeta["role"] != "symbol" {
		t.Fatalf("symbol node = %#v", symbol)
	}
	if symbol.CodeMeta["fileId"] != "file:internal/rag/context.go" {
		t.Fatalf("symbol fileId = %v", symbol.CodeMeta["fileId"])
	}
	if symbol.CodeMeta["packageId"] != "internal/rag" {
		t.Fatalf("symbol packageId = %v, want internal/rag", symbol.CodeMeta["packageId"])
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

// TestBuildCardsUaCodeGraphNormalizesPackageIds exercises the real native data
// shape that broke layer grouping: package node ids carry the "pkg:" prefix plus a
// full import path, file nodes carry absolute extraction-root file paths, and
// external (stdlib / third-party) packages exist only as import targets with no
// files. The normalized packageId must be a clean repo-relative path for internal
// packages, "(root)" for module-root files and a single shared "External" layer for
// every external package — while node.ID stays the raw id so edges never break.
func TestBuildCardsUaCodeGraphNormalizesPackageIds(t *testing.T) {
	const (
		agentPkg = "pkg:github.com/quboliu/code-scalpel/backend/pkg/agent"
		agentSrc = "/tmp/job-7/source/pkg/agent/agent.go"
		rootPkg  = "pkg:github.com/quboliu/code-scalpel/backend"
		rootSrc  = "/tmp/job-7/source/main.go"
	)
	graph := &GraphResponse{
		GraphVersion: "graph-v1",
		Nodes: []GraphNode{
			{ID: agentPkg, Type: "Package", Name: "agent", Properties: map[string]any{"qualified_name": "github.com/quboliu/code-scalpel/backend/pkg/agent", "file_count": "1"}},
			{ID: "file:agent/agent.go", Type: "File", Name: "agent.go", Properties: map[string]any{"file": agentSrc}},
			{ID: "func:agent.Run", Type: "Function", Name: "Run", Properties: map[string]any{"file": agentSrc}},
			{ID: rootPkg, Type: "Package", Name: "main", Properties: map[string]any{"file_count": "1"}},
			{ID: "file:root/main.go", Type: "File", Name: "main.go", Properties: map[string]any{"file": rootSrc}},
			{ID: "pkg:go/ast", Type: "Package", Name: "ast"},
			{ID: "pkg:sync/atomic", Type: "Package", Name: "atomic"},
		},
		Edges: []neo4j.Edge{
			{Source: agentPkg, Target: "file:agent/agent.go", Type: "CONTAINS"},
			{Source: "file:agent/agent.go", Target: "func:agent.Run", Type: "DECLARES"},
			{Source: rootPkg, Target: "file:root/main.go", Type: "CONTAINS"},
			{Source: agentPkg, Target: "pkg:go/ast", Type: "IMPORTS"},
			{Source: agentPkg, Target: "pkg:sync/atomic", Type: "IMPORTS"},
		},
	}

	out := BuildCardsUaCodeGraph(&models.Project{Name: "Dogfood"}, graph)

	nodesByID := map[string]CardsUaCodeNode{}
	for _, node := range out.Nodes {
		nodesByID[node.ID] = node
	}
	wantPackageID := map[string]string{
		agentPkg:              "pkg/agent",
		"file:agent/agent.go": "pkg/agent",
		"func:agent.Run":      "pkg/agent",
		rootPkg:               "(root)",
		"file:root/main.go":   "(root)",
		"pkg:go/ast":          "External",
		"pkg:sync/atomic":     "External",
	}
	for id, want := range wantPackageID {
		node, ok := nodesByID[id]
		if !ok {
			t.Fatalf("missing node %q in output", id)
		}
		if got := node.CodeMeta["packageId"]; got != want {
			t.Fatalf("node %q packageId = %v, want %q", id, got, want)
		}
		// node.ID must remain the raw id (edge endpoints depend on it).
		if node.ID != id {
			t.Fatalf("node id mutated: got %q, want %q", node.ID, id)
		}
		// No normalized packageId may ever leak a raw "pkg:" import-path id.
		if pid, _ := node.CodeMeta["packageId"].(string); strings.HasPrefix(pid, "pkg:") {
			t.Fatalf("node %q leaked raw packageId %q", id, pid)
		}
	}

	layersByName := map[string]CardsUaLayer{}
	for _, layer := range out.Layers {
		layersByName[layer.Name] = layer
	}
	for _, name := range []string{"pkg/agent", "(root)", "External"} {
		if _, ok := layersByName[name]; !ok {
			t.Fatalf("missing %q layer; layers = %#v", name, out.Layers)
		}
	}
	if got := len(out.Layers); got != 3 {
		t.Fatalf("layers = %d, want 3 (pkg/agent + (root) + External): %#v", got, out.Layers)
	}
	external := layersByName["External"]
	gotExternal := map[string]bool{}
	for _, id := range external.NodeIDs {
		gotExternal[id] = true
	}
	if !gotExternal["pkg:go/ast"] || !gotExternal["pkg:sync/atomic"] {
		t.Fatalf("External layer must collapse both external packages, got %#v", external.NodeIDs)
	}
}
