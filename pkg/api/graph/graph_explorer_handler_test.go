package graph

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
	"github.com/quboliu/code-scalpel/backend/pkg/ratelimit"
)

func TestGraphExplorerSchemaAndStatisticsHandlersUseInjectedReaders(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	schema := &memstore.GraphSchemaFake{Schemas: map[string]string{
		projectID.String(): strings.Join([]string{
			"## 节点类型",
			"- [Entity Function]: 3 个",
			"- [Entity Struct]: 1 个",
			"",
			"## 关系类型",
			"- (Function)-[CALLS]->(Function): 2 条",
			"- (Method)-[CALLS]->(Function): 4 条",
			"- (Struct)-[IMPLEMENTS]->(Interface): 1 条",
			"",
			"## 常用属性",
			"所有节点都有以下属性：",
			"- project_id (string): 项目ID",
			"- name (string): 实体短名称",
			"- signature (string): 函数签名",
			"",
			"## 查询示例",
			"MATCH (n) RETURN n",
		}, "\n"),
	}}
	insights := &memstore.InsightFake{Stats: map[string]query.GraphStats{
		projectID.String(): {
			TotalNodes:  4,
			TotalEdges:  6,
			NodesByType: []query.TypeCount{{Type: "Function", Count: 3}, {Type: "Struct", Count: 1}},
			EdgesByType: []query.TypeCount{{Type: "CALLS", Count: 6}},
		},
	}}
	router := newGraphExplorerTestRouter(NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{
		schema:   schema,
		insights: insights,
	}), ownerID)

	rec := performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/schema")
	if rec.Code != http.StatusOK {
		t.Fatalf("schema status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	var schemaResp GraphSchemaResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &schemaResp); err != nil {
		t.Fatalf("unmarshal schema response: %v", err)
	}
	if len(schema.Calls) != 1 || schema.Calls[0] != projectID.String() {
		t.Fatalf("schema calls = %#v, want project call", schema.Calls)
	}
	if len(schemaResp.Labels) != 2 || schemaResp.Labels[0] != (GraphSchemaCount{Name: "Function", Count: 3}) {
		t.Fatalf("schema labels = %#v, want parsed labels", schemaResp.Labels)
	}
	if len(schemaResp.RelationshipTypes) != 2 || schemaResp.RelationshipTypes[0] != (GraphSchemaCount{Name: "CALLS", Count: 6}) {
		t.Fatalf("relationship types = %#v, want aggregated CALLS count", schemaResp.RelationshipTypes)
	}
	if strings.Join(schemaResp.PropertyKeys, ",") != "project_id,name,signature" {
		t.Fatalf("property keys = %#v, want parsed property keys", schemaResp.PropertyKeys)
	}

	rec = performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/statistics")
	if rec.Code != http.StatusOK {
		t.Fatalf("statistics status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	var statsResp GraphStatisticsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &statsResp); err != nil {
		t.Fatalf("unmarshal statistics response: %v", err)
	}
	if statsResp.TotalNodes != 4 || statsResp.TotalEdges != 6 || statsResp.Density != 0.5 || statsResp.AvgDegree != 3 {
		t.Fatalf("statistics = %#v, want totals plus derived metrics", statsResp)
	}
	if len(statsResp.NodesByType) != 2 || statsResp.NodesByType[0] != (GraphTypeCount{Type: "Function", Count: 3}) {
		t.Fatalf("nodes_by_type = %#v, want type/count distribution", statsResp.NodesByType)
	}
}

func TestGraphExplorerSearchHandlerClampsLimitAndValidatesQuery(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	search := &memstore.EntitySearchFake{
		SearchEntitiesFunc: func(_ context.Context, projectID, keyword, kind string, limit int) ([]query.EntitySummary, error) {
			return []query.EntitySummary{{
				ID:            "eid-1",
				Name:          keyword,
				Kind:          kind,
				QualifiedName: "pkg." + keyword,
				File:          "pkg/service.go",
				StartLine:     limit,
			}}, nil
		},
	}
	router := newGraphExplorerTestRouter(NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{entitySearch: search}), ownerID)

	rec := performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/search?q=Serve&kind=Function&limit=999")
	if rec.Code != http.StatusOK {
		t.Fatalf("search status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if len(search.SearchEntitiesCalls) != 1 || search.SearchEntitiesCalls[0].Limit != graphExplorerMaxSearchLimit {
		t.Fatalf("search calls = %#v, want limit clamp to %d", search.SearchEntitiesCalls, graphExplorerMaxSearchLimit)
	}
	var resp GraphSearchResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal search response: %v", err)
	}
	if resp.Total != 1 || resp.Items[0].ElementID != "eid-1" || resp.Items[0].StartLine != graphExplorerMaxSearchLimit {
		t.Fatalf("search response = %#v, want catalog-shaped item", resp)
	}

	rec = performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/search?q=x")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("short query status = %d, want %d, body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
	}
}

func TestGraphExplorerNeighborsHandlerFiltersAndClamps(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	sourceIDs := makeIndexedIDs("s", graphExplorerMaxNeighborIDs+1)
	effectiveSources := sourceIDs[:graphExplorerMaxNeighborIDs]
	subgraphIDs := append(append([]string(nil), effectiveSources...), "m1", "m2", "m3")
	browse := &memstore.GraphBrowseFake{NeighborsByEID: map[string]map[string][]string{
		projectID.String(): {
			"s00": []string{"m1", "m2", "m3"},
		},
	}, SubgraphsByEntityIDs: map[string]*query.GraphData{
		memstore.SubgraphByEntityIDsKey(projectID.String(), subgraphIDs): {
			Nodes: []query.GraphNode{
				{ID: "s00", Type: "Function", Name: "Serve", Properties: map[string]any{"embedding": []any{0.1, 0.2}, "file": "serve.go"}},
				{ID: "m1", Type: "Function", Name: "Call"},
				{ID: "m2", Type: "Function", Name: "Caller"},
				{ID: "m3", Type: "Package", Name: "pkg"},
			},
			Edges: []query.GraphEdge{
				{Source: "s00", Target: "m1", Type: "CALLS"},
				{Source: "m2", Target: "s00", Type: "CALLS"},
				{Source: "s00", Target: "m3", Type: "IMPORTS"},
			},
		},
	}}
	router := newGraphExplorerTestRouter(NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{
		browse: browse,
	}), ownerID)

	path := "/api/v1/projects/" + projectID.String() + "/graph/neighbors?ids=" + strings.Join(sourceIDs, ",") + "&direction=out&types=CALLS&limit_per_node=999"
	rec := performGraphExplorerRequest(router, http.MethodGet, path)
	if rec.Code != http.StatusOK {
		t.Fatalf("neighbors status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if len(browse.NeighborsByEIDCalls) != 1 || len(browse.NeighborsByEIDCalls[0].ElementIDs) != graphExplorerMaxNeighborIDs {
		t.Fatalf("neighbor calls = %#v, want ids clamped to %d", browse.NeighborsByEIDCalls, graphExplorerMaxNeighborIDs)
	}
	var resp GraphNeighborsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal neighbors response: %v", err)
	}
	if !resp.Truncated {
		t.Fatalf("neighbors truncated = false, want true for clamped ids/limit")
	}
	if len(resp.Edges) != 1 || resp.Edges[0].Source != "s00" || resp.Edges[0].Target != "m1" || resp.Edges[0].Type != "CALLS" {
		t.Fatalf("neighbors edges = %#v, want outgoing CALLS only", resp.Edges)
	}
	for _, node := range resp.Nodes {
		if node.ID != "s00" {
			continue
		}
		if _, has := node.Properties["embedding"]; has {
			t.Fatalf("node s00 properties = %#v, want embedding stripped from explorer payload", node.Properties)
		}
		if node.Properties["file"] != "serve.go" {
			t.Fatalf("node s00 properties = %#v, want lightweight props kept", node.Properties)
		}
	}

	rec = performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/neighbors?direction=sideways")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("bad direction status = %d, want %d, body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
	}
}

func TestGraphExplorerSubgraphHandlerClampsIDs(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	ids := makeIndexedIDs("n", graphExplorerMaxSubgraphIDs+1)
	effectiveIDs := ids[:graphExplorerMaxSubgraphIDs]
	browse := &memstore.GraphBrowseFake{SubgraphsByEntityIDs: map[string]*query.GraphData{
		memstore.SubgraphByEntityIDsKey(projectID.String(), effectiveIDs): {
			Nodes: []query.GraphNode{{ID: "n00", Type: "Function", Name: "Serve"}},
			Edges: []query.GraphEdge{{Source: "n00", Target: "n01", Type: "CALLS"}},
		},
	}}
	router := newGraphExplorerTestRouter(NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{browse: browse}), ownerID)

	rec := performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/subgraph?ids="+strings.Join(ids, ","))
	if rec.Code != http.StatusOK {
		t.Fatalf("subgraph status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if len(browse.SubgraphEntityIDCalls) != 1 || len(browse.SubgraphEntityIDCalls[0].EntityIDs) != graphExplorerMaxSubgraphIDs {
		t.Fatalf("subgraph calls = %#v, want ids clamped to %d", browse.SubgraphEntityIDCalls, graphExplorerMaxSubgraphIDs)
	}
	var resp GraphSubgraphResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal subgraph response: %v", err)
	}
	if len(resp.Nodes) != 1 || len(resp.Edges) != 1 {
		t.Fatalf("subgraph response = %#v, want injected graph", resp)
	}

	rec = performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/subgraph")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("missing ids status = %d, want %d, body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
	}
}

func TestGraphExplorerAllPathsHandlerClampsAndReturnsPaths(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	paths := make([]query.GraphPath, 0, graphExplorerMaxPathLimit+1)
	for i := 0; i < graphExplorerMaxPathLimit+1; i++ {
		paths = append(paths, query.GraphPath{
			Nodes: []query.PathNode{
				{ID: "from", Name: "From", Type: "Function", QualifiedName: "pkg.From"},
				{ID: fmt.Sprintf("mid-%02d", i), Name: "Mid", Type: "Function"},
				{ID: "to", Name: "To", Type: "Function", QualifiedName: "pkg.To"},
			},
			EdgeTypes: []string{"CALLS", "CALLS"},
			Depth:     2,
		})
	}
	traversal := &memstore.TraversalFake{Paths: map[string]map[string][]query.GraphPath{
		projectID.String(): {
			"from\x00to": paths,
		},
	}}
	// 探索器入参是 elementId；service 层须先经 browse seam 解析成 traversal key。
	browse := &memstore.GraphBrowseFake{ResolvedElementIDs: map[string]map[string]string{
		projectID.String(): {
			"4:eid:1": "from",
			"4:eid:2": "to",
		},
	}}
	router := newGraphExplorerTestRouter(NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{traversal: traversal, browse: browse}), ownerID)

	rec := performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/all-paths?from=4:eid:1&to=4:eid:2&max_depth=99&limit=999")
	if rec.Code != http.StatusOK {
		t.Fatalf("all-paths status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if len(traversal.Calls) != 1 || traversal.Calls[0].MaxDepth != graphExplorerMaxPathDepth || traversal.Calls[0].Limit != graphExplorerMaxPathLimit {
		t.Fatalf("all-paths calls = %#v, want depth/limit clamp", traversal.Calls)
	}
	if traversal.Calls[0].From != "from" || traversal.Calls[0].To != "to" {
		t.Fatalf("all-paths traversal keys = %#v, want elementIds resolved to property ids", traversal.Calls[0])
	}
	if len(browse.ResolveCalls) != 1 {
		t.Fatalf("resolve calls = %#v, want exactly one resolution round-trip", browse.ResolveCalls)
	}
	var resp GraphAllPathsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal all-paths response: %v", err)
	}
	if !resp.Truncated || len(resp.Paths) != graphExplorerMaxPathLimit || resp.Paths[0].Nodes[0].ID != "from" {
		t.Fatalf("all-paths response = %#v, want clamped paths and truncated=true", resp)
	}

	rec = performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/analysis/all-paths?from=from")
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("missing to status = %d, want %d, body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
	}
}

func TestGraphExplorerHandlersRequireAccessibleProject(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	otherID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	router := newGraphExplorerTestRouter(NewService(NewGormRepository(db), config.GraphConfig{}), otherID)

	tests := []string{
		"/api/v1/projects/" + projectID.String() + "/graph/schema",
		"/api/v1/projects/" + projectID.String() + "/graph/statistics",
		"/api/v1/projects/" + projectID.String() + "/graph/search?q=Serve",
		"/api/v1/projects/" + projectID.String() + "/graph/neighbors?ids=s00",
		"/api/v1/projects/" + projectID.String() + "/graph/subgraph?ids=s00",
		"/api/v1/projects/" + projectID.String() + "/graph/analysis/all-paths?from=s00&to=s01",
	}
	for _, path := range tests {
		rec := performGraphExplorerRequest(router, http.MethodGet, path)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("%s status = %d, want %d, body=%s", path, rec.Code, http.StatusForbidden, rec.Body.String())
		}
	}
}

func TestGraphExplorerHandlersReturnUnavailableWhenReaderMissing(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	router := newGraphExplorerTestRouter(NewService(NewGormRepository(db), config.GraphConfig{}), ownerID)

	rec := performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/schema")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("missing reader status = %d, want %d, body=%s", rec.Code, http.StatusServiceUnavailable, rec.Body.String())
	}
}

func TestGraphExplorerCommunityMembersHandlerClampsLimit(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	browse := &memstore.GraphBrowseFake{CommunityMemberGraphs: map[string]map[string]*query.GraphData{
		projectID.String(): {
			"c0001": {
				Nodes: []query.GraphNode{
					{ID: "e1", Type: "Function", Name: "Serve", Properties: map[string]any{"embedding": []any{0.1}}},
					{ID: "e2", Type: "Method", Name: "Handle"},
				},
				Edges: []query.GraphEdge{{Source: "e1", Target: "e2", Type: "CALLS"}},
			},
		},
	}}
	router := newGraphExplorerTestRouter(NewService(NewGormRepository(db), config.GraphConfig{}).WithReadModel(serviceTestReadModel{browse: browse}), ownerID)

	rec := performGraphExplorerRequest(router, http.MethodGet, "/api/v1/projects/"+projectID.String()+"/graph/communities/c0001/members?limit=9999")
	if rec.Code != http.StatusOK {
		t.Fatalf("members status = %d, want %d, body=%s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if len(browse.CommunityMemberCalls) != 1 || browse.CommunityMemberCalls[0].Limit != graphExplorerMaxMemberLimit || browse.CommunityMemberCalls[0].CommunityID != "c0001" {
		t.Fatalf("member calls = %#v, want limit clamped to %d", browse.CommunityMemberCalls, graphExplorerMaxMemberLimit)
	}
	var resp GraphSubgraphResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal members response: %v", err)
	}
	if len(resp.Nodes) != 2 || len(resp.Edges) != 1 {
		t.Fatalf("members response = %#v, want injected subgraph", resp)
	}
	for _, node := range resp.Nodes {
		if _, has := node.Properties["embedding"]; has {
			t.Fatalf("members node %s keeps embedding, want stripped", node.ID)
		}
	}
}

func TestGraphQueryRateLimitReturns429(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	handler := NewHandler(NewService(NewGormRepository(db), config.GraphConfig{})).
		WithQueryRateLimit(middleware.NewRateLimiter(ratelimit.NewInProcessStore(), "graph_query_test", 0.001, 1, middleware.RateLimitByUserOrIP).Middleware())
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(ownerID))

	path := "/api/v1/projects/" + projectID.String() + "/graph/query"
	first := performGraphExplorerRequest(router, http.MethodPost, path)
	if first.Code == http.StatusTooManyRequests {
		t.Fatalf("first query call already rate limited, body=%s", first.Body.String())
	}
	second := performGraphExplorerRequest(router, http.MethodPost, path)
	if second.Code != http.StatusTooManyRequests {
		t.Fatalf("second query status = %d, want %d, body=%s", second.Code, http.StatusTooManyRequests, second.Body.String())
	}
}

func newGraphExplorerTestRouter(svc *Service, userID uuid.UUID) *gin.Engine {
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(userID))
	return router
}

func performGraphExplorerRequest(router http.Handler, method, path string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	return rec
}

func makeIndexedIDs(prefix string, count int) []string {
	ids := make([]string, 0, count)
	for i := 0; i < count; i++ {
		ids = append(ids, fmt.Sprintf("%s%02d", prefix, i))
	}
	return ids
}
