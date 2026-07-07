package graph

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestGetCardsUaCodeGraphReturnsNoContentWhenProducerIsNotReady(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(NewGormRepository(db), config.GraphConfig{}))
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

	handler := NewHandler(NewService(NewGormRepository(db), config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(otherID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/code", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
}

func TestGetCardsUaCodeGraphUsesInjectedCodeDisplayReader(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess, time.Date(2026, 6, 24, 10, 48, 0, 0, time.UTC))

	projection := &query.CodeDisplayProjection{
		Nodes: []query.GraphNode{
			{ID: "file:a.go", Type: "File", Name: "a.go", Properties: map[string]any{"file": "a.go"}},
		},
		Budget:     query.DefaultCodeDisplayBudget(),
		RoleTotals: map[string]query.CodeProjectionCount{"file": {Available: 1, Returned: 1}},
		EdgeTotals: map[string]query.CodeProjectionCount{},
	}
	svc := NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{
		code: &memstore.CodeDisplayFake{
			Projections: map[string]*query.CodeDisplayProjection{projectID.String(): projection},
		},
	})

	body, etag, err := svc.GetCardsUaCodeGraph(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("GetCardsUaCodeGraph: %v", err)
	}
	if len(body) == 0 || etag == "" {
		t.Fatalf("body len=%d etag=%q, want non-empty body and etag", len(body), etag)
	}
	var got CardsUaCodeGraphResponse
	if err := json.Unmarshal(body, &got); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if got.Kind != "code" {
		t.Fatalf("kind = %q, want code", got.Kind)
	}
	if len(got.Nodes) != 1 || got.Nodes[0].ID != "file:a.go" {
		t.Fatalf("nodes = %+v, want injected projection node", got.Nodes)
	}
}

func TestBuildCardsUaCodeGraphDerivesPackageFileSymbolRoles(t *testing.T) {
	project := &models.Project{
		Name:        "Code Scalpel",
		Description: "Semantic code graph",
		Language:    "Go",
	}
	projection := &query.CodeDisplayProjection{
		Nodes: []query.GraphNode{
			{ID: "pkg:internal/rag", Type: "Package", Name: "internal/rag", Properties: map[string]any{"package": "internal/rag"}},
			{ID: "file:internal/rag/context.go", Type: "File", Name: "context.go", Properties: map[string]any{"file": "internal/rag/context.go", "loc": 120}},
			{ID: "method:internal/rag.Analyze", Type: "Method", Name: "Analyze", Properties: map[string]any{"file": "internal/rag/context.go", "loc": "58"}},
			{ID: "pkg:pkg/graph", Type: "Package", Name: "pkg/graph", Properties: map[string]any{"package": "pkg/graph"}},
			{ID: "file:pkg/graph/query.go", Type: "File", Name: "query.go", Properties: map[string]any{"file": "pkg/graph/query.go", "loc": 80}},
			{ID: "func:pkg/graph.Query", Type: "Function", Name: "Query", Properties: map[string]any{"file": "pkg/graph/query.go"}},
		},
		// symbol->symbol CALLS; the dangling CALLS to "missing" must be dropped by the builder.
		RelationEdges: []query.GraphEdge{
			{Source: "method:internal/rag.Analyze", Target: "func:pkg/graph.Query", Type: "CALLS"},
			{Source: "method:internal/rag.Analyze", Target: "missing", Type: "CALLS"},
		},
		FilePackage: map[string]string{
			"file:internal/rag/context.go": "pkg:internal/rag",
			"file:pkg/graph/query.go":      "pkg:pkg/graph",
		},
		SymbolPackage: map[string]string{
			"method:internal/rag.Analyze": "pkg:internal/rag",
			"func:pkg/graph.Query":        "pkg:pkg/graph",
		},
		SymbolFile: map[string]string{
			"method:internal/rag.Analyze": "file:internal/rag/context.go",
			"func:pkg/graph.Query":        "file:pkg/graph/query.go",
		},
		DisplayDegree:   map[string]int{"method:internal/rag.Analyze": 1, "func:pkg/graph.Query": 1},
		SelectionReason: map[string]string{"method:internal/rag.Analyze": "all", "func:pkg/graph.Query": "all"},
		Budget:          query.DefaultCodeDisplayBudget(),
		RoleTotals: map[string]query.CodeProjectionCount{
			"package": {Available: 2, Returned: 2},
			"file":    {Available: 2, Returned: 2},
			"symbol":  {Available: 2, Returned: 2},
		},
		EdgeTotals: map[string]query.CodeProjectionCount{"CALLS": {Available: 1, Returned: 1}},
	}

	out := BuildCardsUaCodeGraph(project, projection, "graph-v1")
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
		// Every node carries a color and a selection reason (sampling honesty).
		if node.CodeMeta["color"] == nil || node.CodeMeta["color"] == "" {
			t.Fatalf("node %s missing codeMeta.color", node.ID)
		}
		if node.CodeMeta["selectionReason"] != "all" {
			t.Fatalf("node %s selectionReason = %v, want all", node.ID, node.CodeMeta["selectionReason"])
		}
	}

	pkg := nodesByID["pkg:internal/rag"]
	if pkg.CodeMeta["role"] != "package" || pkg.Type != "module" {
		t.Fatalf("package node = %#v", pkg)
	}
	if pkg.CodeMeta["packageId"] != "internal/rag" {
		t.Fatalf("package packageId = %v, want internal/rag", pkg.CodeMeta["packageId"])
	}
	// Real structural metrics live on the package (replacing the constant-0 spread).
	if _, ok := pkg.CodeMeta["spread"]; !ok {
		t.Fatalf("package missing codeMeta.spread: %#v", pkg.CodeMeta)
	}
	if pkg.CodeMeta["fileCount"] != 1 {
		t.Fatalf("package fileCount = %v, want 1", pkg.CodeMeta["fileCount"])
	}
	if pkg.CodeMeta["symbolCount"] != 1 {
		t.Fatalf("package symbolCount = %v, want 1", pkg.CodeMeta["symbolCount"])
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
	if symbol.CodeMeta["displayDegree"] != 1 {
		t.Fatalf("symbol displayDegree = %v, want 1", symbol.CodeMeta["displayDegree"])
	}

	// Only the symbol->symbol CALLS survives; the dangling CALLS to "missing" is dropped.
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

	// Diagnostics envelope.
	if out.Diagnostics.Truncated {
		t.Fatalf("expected not truncated for tiny projection")
	}
	if out.Diagnostics.Budget.PolicyVersion != "code-projection-v1" {
		t.Fatalf("policyVersion = %q", out.Diagnostics.Budget.PolicyVersion)
	}
	if c := out.Diagnostics.Totals.Roles["symbol"]; c.Available != 2 || c.Returned != 2 {
		t.Fatalf("symbol totals = %#v", c)
	}
	if c := out.Diagnostics.Totals.Edges["calls"]; c.Available != 1 || c.Returned != 1 {
		t.Fatalf("calls totals = %#v", c)
	}

	if _, err := json.Marshal(out); err != nil {
		t.Fatalf("marshal UA code graph: %v", err)
	}
}

// TestBuildCardsUaCodeGraphNormalizesPackageIdsAndDependencies exercises the real
// native data shape: package node ids carry the "pkg:" prefix plus a full import
// path, file nodes carry absolute extraction-root file paths, module-root files have
// no sub-directory, and IMPORTS become package→package dependency edges (NOT symbol
// relations) keyed by the normalized grouping id. External packages are no longer
// emitted as nodes (they are dropped from the projection), so there is no "External"
// layer; node.ID stays the raw id so edges never break.
func TestBuildCardsUaCodeGraphNormalizesPackageIdsAndDependencies(t *testing.T) {
	const (
		agentPkg = "pkg:github.com/quboliu/code-scalpel/backend/pkg/agent"
		agentSrc = "/tmp/job-7/source/pkg/agent/agent.go"
		toolPkg  = "pkg:github.com/quboliu/code-scalpel/backend/pkg/tool"
		toolSrc  = "/tmp/job-7/source/pkg/tool/tool.go"
		rootPkg  = "pkg:github.com/quboliu/code-scalpel/backend"
		rootSrc  = "/tmp/job-7/source/main.go"
	)
	projection := &query.CodeDisplayProjection{
		Nodes: []query.GraphNode{
			{ID: agentPkg, Type: "Package", Name: "agent", Properties: map[string]any{"qualified_name": "github.com/quboliu/code-scalpel/backend/pkg/agent"}},
			{ID: "file:agent/agent.go", Type: "File", Name: "agent.go", Properties: map[string]any{"file": agentSrc}},
			{ID: "func:agent.Run", Type: "Function", Name: "Run", Properties: map[string]any{"file": agentSrc}},
			{ID: toolPkg, Type: "Package", Name: "tool", Properties: map[string]any{"qualified_name": "github.com/quboliu/code-scalpel/backend/pkg/tool"}},
			{ID: "file:tool/tool.go", Type: "File", Name: "tool.go", Properties: map[string]any{"file": toolSrc}},
			{ID: "func:tool.Help", Type: "Function", Name: "Help", Properties: map[string]any{"file": toolSrc}},
			{ID: rootPkg, Type: "Package", Name: "main", Properties: map[string]any{}},
			{ID: "file:root/main.go", Type: "File", Name: "main.go", Properties: map[string]any{"file": rootSrc}},
		},
		// IMPORTS aggregated as internal->internal package dependency (raw package ids).
		PackageImports: []query.CodePackageDependency{
			{SourceID: agentPkg, TargetID: toolPkg, Count: 1},
		},
		FilePackage: map[string]string{
			"file:agent/agent.go": agentPkg,
			"file:tool/tool.go":   toolPkg,
			"file:root/main.go":   rootPkg,
		},
		SymbolPackage: map[string]string{
			"func:agent.Run": agentPkg,
			"func:tool.Help": toolPkg,
		},
		SymbolFile: map[string]string{
			"func:agent.Run": "file:agent/agent.go",
			"func:tool.Help": "file:tool/tool.go",
		},
		SelectionReason: map[string]string{"func:agent.Run": "all", "func:tool.Help": "all"},
		Budget:          query.DefaultCodeDisplayBudget(),
		// 3 internal-source imports total (e.g. agent->tool + agent->2 stdlib), 1 internal->internal returned.
		ImportAvailable: 3,
		RoleTotals: map[string]query.CodeProjectionCount{
			"package": {Available: 3, Returned: 3},
			"file":    {Available: 3, Returned: 3},
			"symbol":  {Available: 2, Returned: 2},
		},
	}

	out := BuildCardsUaCodeGraph(&models.Project{Name: "Dogfood"}, projection, "graph-v1")

	nodesByID := map[string]CardsUaCodeNode{}
	for _, node := range out.Nodes {
		nodesByID[node.ID] = node
	}
	wantPackageID := map[string]string{
		agentPkg:              "pkg/agent",
		"file:agent/agent.go": "pkg/agent",
		"func:agent.Run":      "pkg/agent",
		toolPkg:               "pkg/tool",
		rootPkg:               "(root)",
		"file:root/main.go":   "(root)",
	}
	for id, want := range wantPackageID {
		node, ok := nodesByID[id]
		if !ok {
			t.Fatalf("missing node %q in output", id)
		}
		if got := node.CodeMeta["packageId"]; got != want {
			t.Fatalf("node %q packageId = %v, want %q", id, got, want)
		}
		if node.ID != id {
			t.Fatalf("node id mutated: got %q, want %q", node.ID, id)
		}
		if pid, _ := node.CodeMeta["packageId"].(string); strings.HasPrefix(pid, "pkg:") {
			t.Fatalf("node %q leaked raw packageId %q", id, pid)
		}
	}

	// No external package nodes survive (go/ast etc. are dropped from the projection).
	for _, node := range out.Nodes {
		if node.CodeMeta["packageId"] == "External" {
			t.Fatalf("unexpected External-grouped node %q", node.ID)
		}
	}

	layersByName := map[string]CardsUaLayer{}
	for _, layer := range out.Layers {
		layersByName[layer.Name] = layer
	}
	for _, name := range []string{"pkg/agent", "pkg/tool", "(root)"} {
		if _, ok := layersByName[name]; !ok {
			t.Fatalf("missing %q layer; layers = %#v", name, out.Layers)
		}
	}
	if _, ok := layersByName["External"]; ok {
		t.Fatalf("did not expect an External layer; layers = %#v", out.Layers)
	}
	if got := len(out.Layers); got != 3 {
		t.Fatalf("layers = %d, want 3 (pkg/agent + pkg/tool + (root)): %#v", got, out.Layers)
	}

	// IMPORTS surface as a package dependency edge keyed by the normalized group id.
	if got := len(out.DependencyEdges); got != 1 {
		t.Fatalf("dependencyEdges = %d, want 1: %#v", got, out.DependencyEdges)
	}
	dep := out.DependencyEdges[0]
	if dep.Source != "pkg/agent" || dep.Target != "pkg/tool" {
		t.Fatalf("dependency endpoints = %s -> %s, want pkg/agent -> pkg/tool", dep.Source, dep.Target)
	}
	if dep.RelType != "imports" || dep.SourceRole != "package" || dep.TargetRole != "package" || dep.Count != 1 {
		t.Fatalf("dependency edge = %#v", dep)
	}

	// IMPORTS must NOT appear as a symbol relation edge.
	for _, e := range out.Edges {
		if e.Type == "imports" {
			t.Fatalf("IMPORTS leaked into symbol edges: %#v", e)
		}
	}

	// Dependency diagnostics: 3 internal-source imports available, 1 internal->internal returned.
	if c := out.Diagnostics.Totals.Edges["dependency"]; c.Available != 3 || c.Returned != 1 {
		t.Fatalf("dependency totals = %#v, want {3,1}", c)
	}
}

// TestBuildCardsUaCodeGraphAnchorsJoernShapeByDirectory locks the language-agnostic
// builder fix (root cause #2): for joern sources (rust/cpp/c/python) the File path is
// carried in name (file/file_path/path empty) and there are NO Package nodes / no
// Package-CONTAINS-File membership. The structural view must still (a) stamp each
// symbol's fileId so the frontend keeps it (cardsUaCodeAdapter drops fileId-less
// symbols), and (b) group every node into a layer by the directory of its own file,
// mirroring the Map GeoJSON ground truth (path.Dir(FileID)). Before the fix non-Go
// sources returned fileId-less symbols and zero layers.
func TestBuildCardsUaCodeGraphAnchorsJoernShapeByDirectory(t *testing.T) {
	projection := &query.CodeDisplayProjection{
		Nodes: []query.GraphNode{
			// joern File nodes: repo-relative path lives in name; file is PRESENT-but-empty
			// (file="" with file_path/path absent) — this exact shape collapsed every joern
			// file into "(root)" until firstAnyProperty learned to skip empty strings.
			{ID: "file:a", Type: "File", Name: "tokio/benches/copy.rs", Properties: map[string]any{"file": "", "name": "tokio/benches/copy.rs"}},
			{ID: "file:b", Type: "File", Name: "tokio/net/tcp.rs", Properties: map[string]any{"file": "", "name": "tokio/net/tcp.rs"}},
			// joern symbols: file property holds the path.
			{ID: "sym:a1", Type: "Method", Name: "copy_mem", Properties: map[string]any{"file": "tokio/benches/copy.rs", "start_line": 10}},
			{ID: "sym:b1", Type: "Struct", Name: "TcpStream", Properties: map[string]any{"file": "tokio/net/tcp.rs", "start_line": 20}},
		},
		// As the projection's name-fallback anchoring resolves them (fix #1):
		SymbolFile: map[string]string{"sym:a1": "file:a", "sym:b1": "file:b"},
		// joern has no Package nodes and no Package-CONTAINS-File membership.
		SymbolPackage:   map[string]string{},
		FilePackage:     map[string]string{},
		SelectionReason: map[string]string{"sym:a1": "all", "sym:b1": "all"},
		Budget:          query.DefaultCodeDisplayBudget(),
	}

	out := BuildCardsUaCodeGraph(&models.Project{Name: "tokio", Language: "Rust"}, projection, "graph-v1")

	nodesByID := map[string]CardsUaCodeNode{}
	for _, n := range out.Nodes {
		nodesByID[n.ID] = n
	}

	// (a) symbols anchor: fileId stamped so the frontend keeps them.
	if got := nodesByID["sym:a1"].CodeMeta["fileId"]; got != "file:a" {
		t.Fatalf("sym:a1 fileId = %v, want file:a", got)
	}
	if got := nodesByID["sym:b1"].CodeMeta["fileId"]; got != "file:b" {
		t.Fatalf("sym:b1 fileId = %v, want file:b", got)
	}

	// (b) directory grouping: every node grouped by path.Dir of its file (no Package node).
	wantGroup := map[string]string{
		"file:a": "tokio/benches",
		"sym:a1": "tokio/benches",
		"file:b": "tokio/net",
		"sym:b1": "tokio/net",
	}
	for id, want := range wantGroup {
		if got := nodesByID[id].CodeMeta["packageId"]; got != want {
			t.Fatalf("node %q packageId = %v, want %q", id, got, want)
		}
	}

	// joern file nodes display their name-carried path.
	if got := nodesByID["file:a"].FilePath; got != "tokio/benches/copy.rs" {
		t.Fatalf("file:a filePath = %q, want tokio/benches/copy.rs", got)
	}

	// layers form by directory (this was 0 before the fix).
	layerNames := map[string]bool{}
	for _, l := range out.Layers {
		layerNames[l.Name] = true
	}
	for _, want := range []string{"tokio/benches", "tokio/net"} {
		if !layerNames[want] {
			t.Fatalf("missing %q layer; layers = %#v", want, out.Layers)
		}
	}
	if got := len(out.Layers); got != 2 {
		t.Fatalf("layers = %d, want 2: %#v", got, out.Layers)
	}
}

// TestBuildCardsUaCodeGraphMapsInheritanceAndOverrideEdges locks task 202606202145 at the
// builder seam: EXTENDS (class inheritance) maps to the existing "inherits" display edge and
// OVERRIDES (method override) maps to the new "overrides" display edge, both carry sane
// in-range weights, and the diagnostics totals honestly count "extends"/"overrides" (keyed by
// the raw IR type, lower-cased) so the graph never shows edges the totals omit.
func TestBuildCardsUaCodeGraphMapsInheritanceAndOverrideEdges(t *testing.T) {
	projection := &query.CodeDisplayProjection{
		Nodes: []query.GraphNode{
			{ID: "pkg:app", Type: "Package", Name: "app", Properties: map[string]any{"package": "app"}},
			{ID: "file:app/x.java", Type: "File", Name: "x.java", Properties: map[string]any{"file": "app/x.java"}},
			{ID: "class:Base", Type: "Class", Name: "Base", Properties: map[string]any{"file": "app/x.java"}},
			{ID: "class:Derived", Type: "Class", Name: "Derived", Properties: map[string]any{"file": "app/x.java"}},
			{ID: "method:Base.run", Type: "Method", Name: "run", Properties: map[string]any{"file": "app/x.java"}},
			{ID: "method:Derived.run", Type: "Method", Name: "run", Properties: map[string]any{"file": "app/x.java"}},
		},
		RelationEdges: []query.GraphEdge{
			{Source: "class:Derived", Target: "class:Base", Type: "EXTENDS"},
			{Source: "method:Derived.run", Target: "method:Base.run", Type: "OVERRIDES"},
		},
		FilePackage: map[string]string{"file:app/x.java": "pkg:app"},
		SymbolPackage: map[string]string{
			"class:Base": "pkg:app", "class:Derived": "pkg:app",
			"method:Base.run": "pkg:app", "method:Derived.run": "pkg:app",
		},
		SymbolFile: map[string]string{
			"class:Base": "file:app/x.java", "class:Derived": "file:app/x.java",
			"method:Base.run": "file:app/x.java", "method:Derived.run": "file:app/x.java",
		},
		DisplayDegree: map[string]int{
			"class:Base": 1, "class:Derived": 1, "method:Base.run": 1, "method:Derived.run": 1,
		},
		SelectionReason: map[string]string{
			"class:Base": "all", "class:Derived": "all", "method:Base.run": "all", "method:Derived.run": "all",
		},
		Budget: query.DefaultCodeDisplayBudget(),
		EdgeTotals: map[string]query.CodeProjectionCount{
			"EXTENDS":   {Available: 1, Returned: 1},
			"OVERRIDES": {Available: 1, Returned: 1},
		},
	}

	out := BuildCardsUaCodeGraph(&models.Project{Name: "Java App", Language: "Java"}, projection, "graph-v1")

	edgesByType := map[string]CardsUaCodeEdge{}
	for _, e := range out.Edges {
		edgesByType[e.Type] = e
		if e.Weight < 0 || e.Weight > 1 {
			t.Fatalf("edge %s weight = %v, want [0,1]", e.Type, e.Weight)
		}
		if e.Direction != "forward" {
			t.Fatalf("edge %s direction = %q, want forward", e.Type, e.Direction)
		}
	}
	if got := len(out.Edges); got != 2 {
		t.Fatalf("edges len = %d, want 2 (inherits + overrides): %#v", got, out.Edges)
	}

	inherits, ok := edgesByType["inherits"]
	if !ok {
		t.Fatalf("missing inherits edge; edges = %#v", out.Edges)
	}
	if inherits.Source != "class:Derived" || inherits.Target != "class:Base" {
		t.Fatalf("inherits edge = %#v, want class:Derived -> class:Base", inherits)
	}
	overrides, ok := edgesByType["overrides"]
	if !ok {
		t.Fatalf("missing overrides edge; edges = %#v", out.Edges)
	}
	if overrides.Source != "method:Derived.run" || overrides.Target != "method:Base.run" {
		t.Fatalf("overrides edge = %#v, want method:Derived.run -> method:Base.run", overrides)
	}

	// Diagnostics totals are keyed by the raw IR type (lower-cased), so the graph never shows
	// inheritance/override edges the totals omit.
	if c := out.Diagnostics.Totals.Edges["extends"]; c.Available != 1 || c.Returned != 1 {
		t.Fatalf("extends totals = %#v, want {1,1}", c)
	}
	if c := out.Diagnostics.Totals.Edges["overrides"]; c.Available != 1 || c.Returned != 1 {
		t.Fatalf("overrides totals = %#v, want {1,1}", c)
	}

	if _, err := json.Marshal(out); err != nil {
		t.Fatalf("marshal UA code graph: %v", err)
	}
}

// TestCardsUaCommonRootPrefixStripsArchiveRoot locks the archive-root fix: zip-extracted
// sources (tokio-1.41.0/, zod-3.25.76/ ...) share the archive top dir on every group, which
// collapsed the whole project into one frontend layer (layerIdForPackage uses parts[0]).
// The shared segment is stripped from node groups and dependency endpoints; Go repos, which
// share no common root, are left untouched.
func TestCardsUaCommonRootPrefixStripsArchiveRoot(t *testing.T) {
	g := map[string]string{
		"a": "tokio-1.41.0/tokio/net",
		"b": "tokio-1.41.0/tokio/io",
		"c": "tokio-1.41.0/benches",
		"d": "tokio-1.41.0", // archive-root-level file -> collapses to the shared root layer
		"e": cardsUaExternalPackageLayer,
	}
	if got := cardsUaArchiveRootSegment(g); got != "tokio-1.41.0" {
		t.Fatalf("common prefix = %q, want tokio-1.41.0", got)
	}
	cardsUaStripLayerPrefix(g, "tokio-1.41.0")
	want := map[string]string{
		"a": "tokio/net", "b": "tokio/io", "c": "benches",
		"d": cardsUaRootPackageLayer, "e": cardsUaExternalPackageLayer,
	}
	for k, v := range want {
		if g[k] != v {
			t.Fatalf("group[%s] = %q, want %q", k, g[k], v)
		}
	}

	// Go repo: pkg/ vs cmd/ vs internal/ share no leading segment -> no strip.
	goGroups := map[string]string{"x": "pkg/agent", "y": "cmd/cli", "z": "internal/models"}
	if got := cardsUaArchiveRootSegment(goGroups); got != "" {
		t.Fatalf("go common prefix = %q, want empty (no shared root)", got)
	}
}
