package graph

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestGetCardsUaKnowledgeGraphReturnsNoContentWhenProducerIsNotReady(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(NewGormRepository(db), config.GraphConfig{}))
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

	handler := NewHandler(NewService(NewGormRepository(db), config.GraphConfig{}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(otherID))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/knowledge", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
}

func TestGetCardsUaKnowledgeGraphUsesInjectedKnowledgeReader(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	codeAnalysisAt := time.Date(2026, 6, 24, 11, 7, 0, 0, time.UTC)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess, codeAnalysisAt)

	reader := &memstore.KnowledgeFake{
		Facts: map[string]*query.GraphData{
			projectID.String(): {
				Nodes: []query.GraphNode{{
					ID:   "file:pkg/graph/knowledge.go",
					Type: "File",
					Name: "knowledge.go",
					Properties: map[string]any{
						"id":             "file:pkg/graph/knowledge.go",
						"file":           "pkg/graph/knowledge.go",
						"layout_version": "layout-v1",
					},
				}},
			},
		},
		MaxNodes: map[string]int{},
	}
	svc := NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{knowledge: reader})

	got, err := svc.GetCardsUaKnowledgeGraph(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("GetCardsUaKnowledgeGraph returned error: %v", err)
	}
	if got.Kind != "knowledge" {
		t.Fatalf("kind = %q, want knowledge", got.Kind)
	}
	if got.Project.AnalyzedAt != codeAnalysisAt.UTC().Format(time.RFC3339Nano) {
		t.Fatalf("project analyzed_at = %q, want code analysis version", got.Project.AnalyzedAt)
	}
	if len(got.Nodes) != 1 || got.Nodes[0].ID != "file:pkg/graph/knowledge.go" {
		t.Fatalf("nodes = %#v, want injected knowledge facts node", got.Nodes)
	}
	if reader.MaxNodes[projectID.String()] != cardsUaKnowledgeMaxNodes {
		t.Fatalf("maxNodes = %d, want %d", reader.MaxNodes[projectID.String()], cardsUaKnowledgeMaxNodes)
	}
}

func TestLatestGraphAnalysisVersionIgnoresLaterNonAnalysisJobs(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	codeAnalysisAt := time.Date(2026, 6, 18, 10, 0, 0, 123000000, time.UTC)
	artifactAt := codeAnalysisAt.Add(time.Hour)
	layoutAt := codeAnalysisAt.Add(2 * time.Hour)
	hookAt := codeAnalysisAt.Add(3 * time.Hour)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess, codeAnalysisAt)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeArtifactProfile, models.JobStatusSuccess, artifactAt)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeLayoutRebuild, models.JobStatusSuccess, layoutAt)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeHookExecute, models.JobStatusSuccess, hookAt)

	got, err := NewService(NewGormRepository(db), config.GraphConfig{}).latestGraphAnalysisVersion(context.Background(), projectID)
	if err != nil {
		t.Fatalf("latestGraphAnalysisVersion: %v", err)
	}
	want := codeAnalysisAt.UTC().Format(time.RFC3339Nano)
	if got != want {
		t.Fatalf("version = %q, want latest code_analysis %q", got, want)
	}
}

func TestGetProjectInsightsUsesLatestCodeAnalysisVersion(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	codeAnalysisAt := time.Date(2026, 6, 18, 10, 0, 0, 123000000, time.UTC)
	artifactAt := codeAnalysisAt.Add(time.Hour)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess, codeAnalysisAt)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeArtifactProfile, models.JobStatusSuccess, artifactAt)

	insertGraphInsightSnapshot(t, db, projectID, codeAnalysisAt.UTC().Format(time.RFC3339Nano), GraphInsightsResponse{
		Summary: GraphInsightsSummary{Packages: 7},
	})
	insertGraphInsightSnapshot(t, db, projectID, artifactAt.UTC().Format(time.RFC3339Nano), GraphInsightsResponse{
		Summary: GraphInsightsSummary{Packages: 99},
	})

	got, err := NewService(NewGormRepository(db), config.GraphConfig{}).GetProjectInsights(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("GetProjectInsights: %v", err)
	}
	if got.Summary.Packages != 7 {
		t.Fatalf("summary.packages = %d, want code_analysis snapshot 7", got.Summary.Packages)
	}
}

func TestCardsUaKnowledgeResponseCacheStoresAndInvalidates(t *testing.T) {
	projectID := uuid.New()
	service := &Service{
		cardsUaKnowledgeCache: make(map[string]cardsUaKnowledgeCacheEntry),
	}
	cacheKey := cardsUaKnowledgeResponseCacheKey(projectID, "v1")
	response := CardsUaKnowledgeGraphResponse{
		Version: "v1",
		Kind:    "knowledge",
		Nodes: []CardsUaKnowledgeNode{{
			ID:         "node:one",
			Type:       "entity",
			Name:       "Analyze",
			Summary:    "fixture",
			Tags:       []string{"method"},
			Complexity: "simple",
		}},
	}

	service.setCachedCardsUaKnowledge(cacheKey, response)
	got, ok := service.getCachedCardsUaKnowledge(cacheKey)
	if !ok {
		t.Fatalf("expected cached UA knowledge response")
	}
	if got.Version != "v1" || len(got.Nodes) != 1 || got.Nodes[0].ID != "node:one" {
		t.Fatalf("cached response = %#v", got)
	}

	service.InvalidateProjectCaches(projectID.String())
	if _, ok := service.getCachedCardsUaKnowledge(cacheKey); ok {
		t.Fatalf("expected project cache invalidation to remove UA knowledge response")
	}
}

func TestCardsUaKnowledgeResponseCacheCleanupRemovesExpiredEntries(t *testing.T) {
	now := time.Now()
	service := &Service{
		cardsUaKnowledgeCache: map[string]cardsUaKnowledgeCacheEntry{
			"cards-knowledge-response:expired:v1": {
				response:  CardsUaKnowledgeGraphResponse{Version: "expired", Kind: "knowledge"},
				expiresAt: now.Add(-time.Minute),
			},
			"cards-knowledge-response:fresh:v1": {
				response:  CardsUaKnowledgeGraphResponse{Version: "fresh", Kind: "knowledge"},
				expiresAt: now.Add(time.Minute),
			},
		},
		lastCacheCleanup: now.Add(-graphCacheCleanupInterval - time.Second),
	}

	service.cleanupExpiredLocked(now)

	if _, ok := service.cardsUaKnowledgeCache["cards-knowledge-response:expired:v1"]; ok {
		t.Fatalf("expected expired UA knowledge response to be removed")
	}
	if _, ok := service.cardsUaKnowledgeCache["cards-knowledge-response:fresh:v1"]; !ok {
		t.Fatalf("expected fresh UA knowledge response to remain")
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
		Edges: []GraphEdge{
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
	if len(out.Tour) != 2 {
		t.Fatalf("tour = %#v", out.Tour)
	}
	if out.Tour[0].Order != 1 || out.Tour[1].Order != 2 {
		t.Fatalf("tour orders = %#v", out.Tour)
	}
	if !containsString(out.Tour[0].NodeIDs, "func:ContextAssembler.Analyze") || !containsString(out.Tour[0].NodeIDs, "file:rag/context.go") {
		t.Fatalf("first tour step should contain primary code nodes, got %#v", out.Tour[0])
	}
	if !containsString(out.Tour[1].NodeIDs, "pkg:rag") {
		t.Fatalf("second tour step should contain concept-like topic nodes, got %#v", out.Tour[1])
	}
	if _, err := json.Marshal(out); err != nil {
		t.Fatalf("marshal UA knowledge graph: %v", err)
	}
}

func TestGraphResponseFromKnowledgeFactsPreservesStableIDs(t *testing.T) {
	facts := &query.GraphData{
		Nodes: []query.GraphNode{
			{
				ID:   "file:pkg/rag/context.go",
				Type: "File",
				Name: "context.go",
				Properties: map[string]any{
					"id":             "file:pkg/rag/context.go",
					"layout_version": "layout-v2",
				},
			},
			{
				ID:   "method:pkg/rag.ContextAssembler.Analyze",
				Type: "Method",
				Name: "Analyze",
				Properties: map[string]any{
					"id":   "method:pkg/rag.ContextAssembler.Analyze",
					"file": "pkg/rag/context.go",
				},
			},
		},
		Edges: []query.GraphEdge{
			{
				Source:     "method:pkg/rag.ContextAssembler.Analyze",
				Target:     "file:pkg/rag/context.go",
				Type:       "DECLARES",
				Properties: map[string]any{"confidence": 1.0},
			},
		},
	}

	out := graphResponseFromKnowledgeFacts(facts, "graph-v2")
	if out.GraphVersion != "graph-v2" {
		t.Fatalf("graph version = %q, want graph-v2", out.GraphVersion)
	}
	if out.LayoutVersion != "layout-v2" {
		t.Fatalf("layout version = %q, want layout-v2", out.LayoutVersion)
	}
	if got := out.Nodes[0].ID; got != "file:pkg/rag/context.go" {
		t.Fatalf("node id = %q, want stable id", got)
	}
	if got := out.Edges[0].Source; got != "method:pkg/rag.ContextAssembler.Analyze" {
		t.Fatalf("edge source = %q, want stable id endpoint", got)
	}
	if got := out.Edges[0].Target; got != "file:pkg/rag/context.go" {
		t.Fatalf("edge target = %q, want stable id endpoint", got)
	}
}

func TestMergeCardsUaSemanticAssetsAddsLexiconAndInsightNodes(t *testing.T) {
	base := &CardsUaKnowledgeGraphResponse{
		Version: "1.0.0",
		Kind:    "knowledge",
		Project: CardsUaProjectMeta{Name: "fixture", Languages: []string{}, Frameworks: []string{}, Description: "fixture"},
		Nodes: []CardsUaKnowledgeNode{
			{
				ID:         "file:pkg/rag/context.go",
				Type:       "article",
				Name:       "context.go",
				FilePath:   "pkg/rag/context.go",
				Summary:    "file",
				Tags:       []string{"file"},
				Complexity: "simple",
			},
			{
				ID:         "method:pkg/rag.ContextAssembler.Analyze",
				Type:       "entity",
				Name:       "Analyze",
				FilePath:   "pkg/rag/context.go",
				Summary:    "method",
				Tags:       []string{"method"},
				Complexity: "moderate",
			},
		},
		Edges: []CardsUaKnowledgeEdge{},
		Layers: []CardsUaLayer{{
			ID:      "neo4j-derived",
			NodeIDs: []string{"file:pkg/rag/context.go", "method:pkg/rag.ContextAssembler.Analyze"},
		}},
		Tour: []CardsUaTourStep{},
	}
	termID := uuid.New()
	terms := []models.LexiconTerm{{
		ID:         termID,
		EntryKind:  models.LexiconEntryKindConcept,
		Scope:      models.LexiconScopeFile,
		ScopeRef:   "missing-node",
		Term:       "Context assembly",
		Category:   models.LexiconCategoryConcept,
		Definition: "Context assembly prepares retrieval input.",
		Aliases:    `["context builder"]`,
		Evidence:   `[{"source":"graph","node_id":"method:pkg/rag.ContextAssembler.Analyze","file":"pkg/rag/context.go","start_line":31}]`,
	}}
	insights := &GraphInsightsResponse{
		Summary: GraphInsightsSummary{Packages: 1, Functions: 2, Methods: 3, Calls: 4, References: 5},
		HotFiles: []GraphHotspotItem{{
			Name:  "context.go",
			File:  "pkg/rag/context.go",
			Score: 88,
		}},
		CrossPackageCalls: []GraphCallPairItem{{
			Source: "pkg/rag",
			Target: "pkg/graph",
			Calls:  12,
			Score:  12,
		}},
	}

	documents := []CardsUaDocumentAsset{{
		ID:        "source:profile-card:fixture",
		Type:      "source",
		Name:      "Project Profile Card",
		Path:      "profile-card.md",
		Content:   "# Project Profile\n\nContext assembly is a core profile topic.",
		AssetKind: "profile_card",
		Category:  "Profile Card",
	}}

	assets := BuildCardsUaSemanticAssets(terms, insights, documents, base)
	merged := MergeCardsUaSemanticAssets(base, assets)

	nodesByID := map[string]CardsUaKnowledgeNode{}
	for _, node := range merged.Nodes {
		nodesByID[node.ID] = node
	}
	lexiconID := "lexicon:concept:" + termID.String()
	if nodesByID[lexiconID].Type != "topic" {
		t.Fatalf("lexicon node = %#v, want topic", nodesByID[lexiconID])
	}
	sourceID := "source:graph-insights:" + shortSemanticHash("Project graph contains 1 packages, 2 functions, 3 methods, 4 calls, and 5 references.")
	if nodesByID[sourceID].Type != "source" {
		t.Fatalf("summary source = %#v, want source", nodesByID[sourceID])
	}
	if nodesByID["source:profile-card:fixture"].Type != "source" {
		t.Fatalf("profile source = %#v, want source", nodesByID["source:profile-card:fixture"])
	}

	hasLexiconEvidenceEdge := false
	hasInsightCitesEdge := false
	hasProfileCitesEdge := false
	hasDanglingEdge := false
	nodeIDs := map[string]struct{}{}
	for _, node := range merged.Nodes {
		nodeIDs[node.ID] = struct{}{}
	}
	for _, edge := range merged.Edges {
		if edge.Source == lexiconID && edge.Target == "method:pkg/rag.ContextAssembler.Analyze" {
			hasLexiconEvidenceEdge = true
		}
		if edge.Type == "cites" && edge.Target == sourceID {
			hasInsightCitesEdge = true
		}
		if edge.Source == "source:profile-card:fixture" && edge.Target == sourceID && edge.Type == "cites" {
			hasProfileCitesEdge = true
		}
		if _, ok := nodeIDs[edge.Source]; !ok {
			hasDanglingEdge = true
		}
		if _, ok := nodeIDs[edge.Target]; !ok {
			hasDanglingEdge = true
		}
	}
	if !hasLexiconEvidenceEdge {
		t.Fatalf("expected lexicon evidence edge, got %#v", merged.Edges)
	}
	if !hasInsightCitesEdge {
		t.Fatalf("expected insight claim to cite source, got %#v", merged.Edges)
	}
	if !hasProfileCitesEdge {
		t.Fatalf("expected profile source to cite insight source, got %#v", merged.Edges)
	}
	if hasDanglingEdge {
		t.Fatalf("merged graph contains dangling semantic edge: %#v", merged.Edges)
	}
	if len(merged.Layers) != 1 || len(merged.Layers[0].NodeIDs) != len(merged.Nodes) {
		t.Fatalf("layer node ids were not refreshed: layer=%#v nodes=%d", merged.Layers, len(merged.Nodes))
	}
	if len(merged.Tour) < 2 {
		t.Fatalf("merged tour should be regenerated with semantic assets, got %#v", merged.Tour)
	}
	tourNodeIDs := map[string]struct{}{}
	for _, step := range merged.Tour {
		for _, nodeID := range step.NodeIDs {
			tourNodeIDs[nodeID] = struct{}{}
		}
	}
	if _, ok := tourNodeIDs["source:profile-card:fixture"]; !ok {
		t.Fatalf("merged tour should include profile document asset, got %#v", merged.Tour)
	}
}

func TestBuildCardsUaKnowledgeTourUsesLayerGroupingWhenAvailable(t *testing.T) {
	nodes := []CardsUaKnowledgeNode{
		{ID: "article:entry", Type: "article", Name: "entry.go", Summary: "Entry", Tags: []string{}, Complexity: "simple"},
		{ID: "entity:handler", Type: "entity", Name: "Handler", Summary: "Handler", Tags: []string{}, Complexity: "moderate"},
		{ID: "article:store", Type: "article", Name: "store.go", Summary: "Store", Tags: []string{}, Complexity: "simple"},
		{ID: "topic:auth", Type: "topic", Name: "Auth", Summary: "Auth concept", Tags: []string{}, Complexity: "simple"},
	}
	edges := []CardsUaKnowledgeEdge{
		{Source: "article:entry", Target: "entity:handler", Type: "mentions", Direction: "forward", Weight: 0.8},
		{Source: "entity:handler", Target: "article:store", Type: "builds_on", Direction: "forward", Weight: 0.6},
	}
	layers := []CardsUaLayer{
		{ID: "api", Name: "API Layer", Description: "API entry points", NodeIDs: []string{"article:entry", "entity:handler"}},
		{ID: "data", Name: "Data Layer", Description: "Persistence", NodeIDs: []string{"article:store"}},
	}

	tour := buildCardsUaKnowledgeTour(nodes, edges, layers)

	if len(tour) != 3 {
		t.Fatalf("tour = %#v, want 3 steps", tour)
	}
	if tour[0].Title != "API Layer" || tour[1].Title != "Data Layer" || tour[2].Title != "Knowledge concepts" {
		t.Fatalf("tour titles = %#v", tour)
	}
	if !containsString(tour[0].NodeIDs, "article:entry") || !containsString(tour[0].NodeIDs, "entity:handler") {
		t.Fatalf("api tour nodes = %#v", tour[0].NodeIDs)
	}
	if !containsString(tour[2].NodeIDs, "topic:auth") {
		t.Fatalf("concept tour nodes = %#v", tour[2].NodeIDs)
	}
}

func containsString(values []string, needle string) bool {
	for _, value := range values {
		if value == needle {
			return true
		}
	}
	return false
}

func insertGraphInsightSnapshot(t *testing.T, db *gorm.DB, projectID uuid.UUID, version string, response GraphInsightsResponse) {
	t.Helper()
	payload, err := json.Marshal(response)
	if err != nil {
		t.Fatalf("marshal graph insight snapshot: %v", err)
	}
	now := time.Now().UTC()
	mustExecLayoutRebuild(t, db, `CREATE TABLE IF NOT EXISTS graph_insight_snapshots (
		id text primary key,
		project_id text not null,
		version text not null,
		payload text not null,
		built_at datetime,
		created_at datetime,
		updated_at datetime
	)`)
	mustExecLayoutRebuild(t, db,
		`INSERT INTO graph_insight_snapshots (id, project_id, version, payload, built_at, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		uuid.New().String(), projectID.String(), version, string(payload), now, now, now)
}
