package graph

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"golang.org/x/sync/singleflight"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/maptile"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/vocabulary"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
)

var (
	ErrProjectNotFound                = errors.New("project not found")
	ErrNotAuthorized                  = errors.New("not authorized to access this project")
	ErrNoSuccessfulAnalysisForLayout  = errors.New("successful analysis required for layout rebuild")
	ErrGraphMapInsightInvalidRequest  = errors.New("invalid map insight request")
	ErrGraphMapInsightContextTooLarge = errors.New("map insight context is too large")
	ErrGraphReadModelNotConfigured    = errors.New("graph read model not configured")
)

// Service handles graph query business logic.
type Service struct {
	db                   *gorm.DB
	rawReader            query.RawReader
	insightReader        query.InsightReader
	traversalReader      query.TraversalReader
	cfgReader            query.CFGReader
	codeReader           query.CodeDisplayReader
	mapGeoReader         query.MapGeoReader
	knowledgeReader      query.KnowledgeReader
	catalogReader        query.CatalogReader
	fileGraphReader      query.FileGraphReader
	browseReader         query.GraphBrowseReader
	schemaReader         query.GraphSchemaReader
	snapshotReader       query.SnapshotReader
	navigationReader     query.NavigationReader
	dependencyReader     query.DependencyReader
	callGraphReader      query.CallGraphReader
	entityRelationReader query.EntityRelationReader
	qualityReader        query.QualityReader
	entitySearchReader   query.EntitySearchReader
	llmProvider          generation.CompletionProvider
	llmModel             string
	ragPipeline          *rag.Pipeline
	// Unified-loop QA path (ADR 0016 §三/§七). QA 已常开（S3 cutover）；
	// 旧 unifiedQAEnabled 开关已删除。Runner 注入即生效。
	unifiedQARunner       UnifiedQARunner
	qaConvStore           QAConversationResolver
	mu                    sync.Mutex
	graphCache            map[string]graphCacheEntry
	cardsUaKnowledgeCache map[string]cardsUaKnowledgeCacheEntry
	insightsCache         map[string]insightsCacheEntry
	drilldownCache        map[string]drilldownCacheEntry
	catalogSummaryCache   map[string]catalogSummaryCacheEntry
	entityRelCache        map[string]entityRelCacheEntry
	lastCacheCleanup      time.Time
	insightsTTL           time.Duration
	prewarmEnabled        bool
	prewarmInterval       time.Duration
	prewarmProjects       int
	snapshotGroup         singleflight.Group
	cardsUaKnowledgeGroup singleflight.Group
	mapTileStore          *maptile.Store
	// 地图 GeoJSON 读时派生缓存（按 project + layoutVersion）：派生确定性，版本不变即复用，
	// 免每次重跑 3 个 Neo4j 读 + treemap/分层/路网/房间派生（首开 7-8s 的主因）。
	mapGeoMu    sync.RWMutex
	mapGeoCache map[string]mapGeoEntry
	// Cards code display projection 缓存（按 project，存 marshaled bytes + etag）：
	// 投影确定性，signature（含 version/scope/budget/policyVersion）不变即复用，免重跑
	// Neo4j 读 + 采样 + builder + marshal。singleflight 防并发重算。对齐 map GeoJSON 缓存纪律。
	codeGraphMu      sync.RWMutex
	codeGraphCache   map[string]codeGraphEntry
	cardsUaCodeGroup singleflight.Group
}

// ReadModel is the Graph HTTP service's read-model Interface. The concrete
// production Module lives in pkg/graph/readmodel; tests can pass fakes.
type ReadModel interface {
	RawReader() query.RawReader
	InsightReader() query.InsightReader
	TraversalReader() query.TraversalReader
	CFGReader() query.CFGReader
	CodeDisplayReader() query.CodeDisplayReader
	MapGeoReader() query.MapGeoReader
	KnowledgeReader() query.KnowledgeReader
	CatalogReader() query.CatalogReader
	FileGraphReader() query.FileGraphReader
	GraphBrowseReader() query.GraphBrowseReader
	GraphSchemaReader() query.GraphSchemaReader
	SnapshotReader() query.SnapshotReader
	NavigationReader() query.NavigationReader
	DependencyReader() query.DependencyReader
	CallGraphReader() query.CallGraphReader
	EntityRelationReader() query.EntityRelationReader
	QualityReader() query.QualityReader
	EntitySearchReader() query.EntitySearchReader
}

type mapGeoEntry struct {
	version string
	body    []byte
}

type codeGraphEntry struct {
	signature string
	etag      string
	body      []byte
}

// NewService creates a new graph service.
func NewService(db *gorm.DB, cfg config.GraphConfig, genCfg ...config.GenerationConfig) *Service {
	ttl := cfg.InsightsCacheTTL
	if ttl <= 0 {
		ttl = 10 * time.Minute
	}
	prewarmInterval := cfg.InsightsPrewarmInterval
	if prewarmInterval <= 0 {
		prewarmInterval = 30 * time.Second
	}
	prewarmProjects := cfg.InsightsPrewarmProjects
	if prewarmProjects < 1 {
		prewarmProjects = 3
	}
	svc := &Service{
		db:                    db,
		graphCache:            make(map[string]graphCacheEntry),
		cardsUaKnowledgeCache: make(map[string]cardsUaKnowledgeCacheEntry),
		insightsCache:         make(map[string]insightsCacheEntry),
		drilldownCache:        make(map[string]drilldownCacheEntry),
		catalogSummaryCache:   make(map[string]catalogSummaryCacheEntry),
		entityRelCache:        make(map[string]entityRelCacheEntry),
		mapGeoCache:           make(map[string]mapGeoEntry),
		codeGraphCache:        make(map[string]codeGraphEntry),
		insightsTTL:           ttl,
		prewarmEnabled:        cfg.InsightsPrewarmEnabled,
		prewarmInterval:       prewarmInterval,
		prewarmProjects:       prewarmProjects,
	}
	if db != nil {
		svc.mapTileStore = maptile.NewStore(db)
	}
	if len(genCfg) > 0 {
		ds := generation.NewDeepSeekClient(genCfg[0])
		if ds != nil && ds.Available() {
			svc.llmProvider = ds
			svc.llmModel = genCfg[0].DefaultModel
			if svc.llmModel == "" {
				svc.llmModel = "deepseek-chat"
			}
		}
	}
	return svc
}

// SetRAGPipeline injects the RAG pipeline after construction (avoids circular dependencies).
func (s *Service) SetRAGPipeline(pipeline *rag.Pipeline) {
	s.ragPipeline = pipeline
}

// WithLLM injects the completion provider used by graph explanations and
// fallback QA paths.
func (s *Service) WithLLM(provider generation.CompletionProvider, model string) *Service {
	if provider == nil || !provider.Available() {
		return s
	}
	s.llmProvider = provider
	s.llmModel = strings.TrimSpace(model)
	if s.llmModel == "" {
		s.llmModel = "deepseek-chat"
	}
	return s
}

// WithReadModel injects typed graph readers after construction.
func (s *Service) WithReadModel(readModel ReadModel) *Service {
	if readModel == nil {
		return s
	}
	s.rawReader = readModel.RawReader()
	s.insightReader = readModel.InsightReader()
	s.traversalReader = readModel.TraversalReader()
	s.cfgReader = readModel.CFGReader()
	s.codeReader = readModel.CodeDisplayReader()
	s.mapGeoReader = readModel.MapGeoReader()
	s.knowledgeReader = readModel.KnowledgeReader()
	s.catalogReader = readModel.CatalogReader()
	s.fileGraphReader = readModel.FileGraphReader()
	s.browseReader = readModel.GraphBrowseReader()
	s.schemaReader = readModel.GraphSchemaReader()
	s.snapshotReader = readModel.SnapshotReader()
	s.navigationReader = readModel.NavigationReader()
	s.dependencyReader = readModel.DependencyReader()
	s.callGraphReader = readModel.CallGraphReader()
	s.entityRelationReader = readModel.EntityRelationReader()
	s.qualityReader = readModel.QualityReader()
	s.entitySearchReader = readModel.EntitySearchReader()
	return s
}

func (s *Service) rawCypher(ctx context.Context, projectID, cypher string, maxRows int) (*query.CypherQueryResult, error) {
	if s.rawReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	return s.rawReader.RawCypher(ctx, projectID, cypher, maxRows)
}

func (s *Service) functionCFG(ctx context.Context, projectID, functionID string) (query.CFGData, error) {
	if s.cfgReader == nil {
		return query.CFGData{}, ErrGraphReadModelNotConfigured
	}
	return s.cfgReader.FunctionCFG(ctx, projectID, functionID)
}

// GetProjectGraph retrieves graph data for a project.
func (s *Service) GetProjectGraph(ctx context.Context, projectID, userID uuid.UUID, maxNodes int) (*GraphResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	version, err := s.buildProjectVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	cacheKey := fmt.Sprintf("graph:%s:%d:%s", projectID.String(), maxNodes, version)

	if cached, ok := s.getCachedGraph(cacheKey); ok {
		metrics.GraphCacheRequestsTotal.WithLabelValues("hit").Inc()
		response := cached
		return &response, nil
	}
	metrics.GraphCacheRequestsTotal.WithLabelValues("miss").Inc()

	if s.browseReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	graphData, err := s.browseReader.ProjectGraph(ctx, projectID.String(), maxNodes)
	if err != nil {
		return nil, err
	}

	response := GraphResponse{
		Nodes:         graphNodesFromQuery(graphData.Nodes),
		Edges:         graphEdgesFromQuery(graphData.Edges),
		TotalNodes:    len(graphData.Nodes),
		TotalEdges:    len(graphData.Edges),
		GraphVersion:  version,
		LayoutVersion: layoutVersionFromQueryNodes(graphData.Nodes),
	}
	s.setCachedGraph(cacheKey, response)
	return &response, nil
}

func (s *Service) GetLayoutCommunities(ctx context.Context, projectID, userID uuid.UUID) (*LayoutCommunitiesResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	graphVersion, err := s.buildProjectVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	if s.browseReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	data, err := s.browseReader.LayoutCommunities(ctx, projectID.String())
	if err != nil {
		return nil, err
	}
	communities := make([]LayoutCommunity, 0, len(data.Communities))
	for _, c := range data.Communities {
		communities = append(communities, LayoutCommunity{
			ID:             c.ID,
			X:              c.X,
			Y:              c.Y,
			NodeCount:      c.NodeCount,
			InternalWeight: c.InternalWeight,
			ExternalWeight: c.ExternalWeight,
		})
	}
	edges := make([]LayoutCommunityEdge, 0, len(data.Edges))
	for _, e := range data.Edges {
		edges = append(edges, LayoutCommunityEdge{
			CommunityA:    e.CommunityA,
			CommunityB:    e.CommunityB,
			SemanticClass: e.SemanticClass,
			EdgeCount:     e.EdgeCount,
		})
	}
	return &LayoutCommunitiesResponse{
		GraphVersion:   graphVersion,
		LayoutVersion:  data.LayoutVersion,
		Communities:    communities,
		CommunityEdges: edges,
	}, nil
}

// RebuildProjectLayout 入队一个 layout_rebuild job，交由持有 layoutPrecomputer 的
// language worker 执行（方案二）。API server 跑 distroless 镜像、起不了 ELK 的 node
// 子进程，故只入队不进程内计算。前端通过产物状态轮询追踪进度。
func (s *Service) RebuildProjectLayout(ctx context.Context, projectID, userID uuid.UUID) (LayoutRebuildStatus, error) {
	if _, err := s.loadOwnedProject(ctx, projectID, userID); err != nil {
		return "", err
	}
	version, err := s.latestCodeAnalysisVersion(ctx, projectID)
	if err != nil {
		return "", err
	}
	if version == "" {
		return "", ErrNoSuccessfulAnalysisForLayout
	}

	options, err := json.Marshal(models.LayoutRebuildOptions{AnalysisVersion: version})
	if err != nil {
		return "", err
	}

	// in-flight 去重：同一项目已有 pending/processing 的 layout_rebuild job 时拒绝再入队。
	// 计数 + 插入放在同一事务里，sqlite 天然串行；多副本 Postgres（READ COMMITTED）下
	// 仍存在极窄竞态，但布局重建幂等（同版本重算结果一致），重复 job 仅浪费一次算力。
	enqueued := false
	if err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var inflight int64
		if err := tx.Model(&models.Job{}).
			Where("project_id = ? AND job_type = ? AND status IN ?",
				projectID, models.JobTypeLayoutRebuild,
				[]models.JobStatus{models.JobStatusPending, models.JobStatusProcessing}).
			Count(&inflight).Error; err != nil {
			return err
		}
		if inflight > 0 {
			return nil
		}
		job := models.Job{
			ID:        uuid.New(),
			ProjectID: projectID,
			Status:    models.JobStatusPending,
			JobType:   models.JobTypeLayoutRebuild,
			Priority:  models.PriorityDefault,
			Language:  models.LayoutRebuildWorkerLanguage,
			Options:   string(options),
		}
		if err := tx.Create(&job).Error; err != nil {
			return err
		}
		enqueued = true
		return nil
	}); err != nil {
		return "", err
	}

	if !enqueued {
		return LayoutRebuildAlreadyRunning, nil
	}

	// 唤醒对应 language worker（不依赖轮询 tick，提升响应）。
	queue.New(s.db).NotifyJobReady(ctx, models.LayoutRebuildWorkerLanguage)
	return LayoutRebuildStarted, nil
}

// GetPackageGraph retrieves the package-level graph for a project.
func (s *Service) GetPackageGraph(ctx context.Context, projectID, userID uuid.UUID) (*PackageGraphResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	if s.browseReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	data, err := s.browseReader.PackageGraph(ctx, projectID.String())
	if err != nil {
		return nil, err
	}

	packages := make([]PackageNode, 0, len(data.Packages))
	for _, p := range data.Packages {
		packages = append(packages, PackageNode{
			ID:             p.ID,
			Name:           p.Name,
			QualifiedName:  p.QualifiedName,
			EntityCount:    p.EntityCount,
			StructCount:    p.StructCount,
			InterfaceCount: p.InterfaceCount,
			FunctionCount:  p.FunctionCount,
			MethodCount:    p.MethodCount,
		})
	}

	edges := make([]PackageEdge, 0, len(data.Edges))
	for _, e := range data.Edges {
		edges = append(edges, PackageEdge{
			Source:    e.Source,
			Target:    e.Target,
			CallCount: e.CallCount,
		})
	}

	return &PackageGraphResponse{
		Packages: packages,
		Edges:    edges,
	}, nil
}

// GetPackageStructure retrieves the internal structure of a specific package.
func (s *Service) GetPackageStructure(ctx context.Context, projectID, userID uuid.UUID, packageName string) (*PackageStructureResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	if s.browseReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	data, err := s.browseReader.PackageStructure(ctx, projectID.String(), packageName)
	if err != nil {
		return nil, err
	}

	entities := make([]PackageEntityNode, 0, len(data.Entities))
	for _, e := range data.Entities {
		entities = append(entities, PackageEntityNode{
			ID:          e.ID,
			Name:        e.Name,
			Type:        e.Type,
			MethodCount: e.MethodCount,
			InCalls:     e.InCalls,
			OutCalls:    e.OutCalls,
		})
	}

	edges := make([]PackageInternalEdge, 0, len(data.Edges))
	for _, e := range data.Edges {
		edges = append(edges, PackageInternalEdge{
			Source: e.Source,
			Target: e.Target,
			Type:   e.Type,
			Count:  e.Count,
		})
	}

	return &PackageStructureResponse{
		PackageName: data.PackageName,
		Entities:    entities,
		Edges:       edges,
	}, nil
}

// GetProjectInsights retrieves graph-derived hotspot insights for a project.
func (s *Service) GetProjectInsights(ctx context.Context, projectID, userID uuid.UUID) (*GraphInsightsResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	version, err := s.latestGraphAnalysisVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	return s.getProjectInsightsSnapshot(ctx, projectID, version)
}

// PrebuildProjectInsights ensures the latest successful version for a project
// has a persisted insights snapshot without requiring a user request.
func (s *Service) PrebuildProjectInsights(ctx context.Context, projectID uuid.UUID) error {
	version, err := s.latestGraphAnalysisVersion(ctx, projectID)
	if err != nil || version == "none" {
		return err
	}
	cacheKey := fmt.Sprintf("insights:%s:%s", projectID.String(), version)

	if _, ok := s.getCachedInsights(cacheKey); ok {
		return nil
	}
	if snapshot, ok, err := s.loadInsightSnapshot(ctx, projectID, version); err != nil {
		return err
	} else if ok {
		s.setCachedInsights(cacheKey, snapshot)
		return nil
	}

	_, err = s.buildInsightsSnapshot(ctx, projectID, version, cacheKey)
	return err
}

// StartBackgroundTasks launches graph insights prewarm tasks.
func (s *Service) StartBackgroundTasks(ctx context.Context) {
	if !s.prewarmEnabled || s.insightReader == nil {
		return
	}
	go s.runInsightsPrewarmLoop(ctx)
}

// InvalidateProjectCaches removes all cached data for a specific project.
func (s *Service) InvalidateProjectCaches(projectID string) {
	s.mu.Lock()
	defer s.mu.Unlock()

	prefix := projectID
	for key := range s.graphCache {
		if containsProjectID(key, prefix) {
			delete(s.graphCache, key)
		}
	}
	for key := range s.cardsUaKnowledgeCache {
		if containsProjectID(key, prefix) {
			delete(s.cardsUaKnowledgeCache, key)
		}
	}
	for key := range s.insightsCache {
		if containsProjectID(key, prefix) {
			delete(s.insightsCache, key)
		}
	}
	for key := range s.drilldownCache {
		if containsProjectID(key, prefix) {
			delete(s.drilldownCache, key)
		}
	}
	for key := range s.catalogSummaryCache {
		if containsProjectID(key, prefix) {
			delete(s.catalogSummaryCache, key)
		}
	}
	for key := range s.entityRelCache {
		if containsProjectID(key, prefix) {
			delete(s.entityRelCache, key)
		}
	}

	slog.Info("已失效项目缓存", "project_id", projectID)
}

// containsProjectID checks if a cache key contains the given project ID.
func containsProjectID(key, projectID string) bool {
	return strings.Contains(key, projectID)
}

// SubscribeCacheInvalidation starts a background listener that invalidates
// caches when workers complete analysis jobs. Uses PostgreSQL LISTEN/NOTIFY.
func (s *Service) SubscribeCacheInvalidation(ctx context.Context, dbDSN string) {
	pl := queue.NewPayloadListener(dbDSN, queue.JobCompletedChannel)
	go pl.Listen(ctx, func(projectID string) {
		s.InvalidateProjectCaches(projectID)
	})
}

func (s *Service) getProjectInsightsSnapshot(ctx context.Context, projectID uuid.UUID, version string) (*GraphInsightsResponse, error) {
	cacheKey := fmt.Sprintf("insights:%s:%s", projectID.String(), version)
	if cached, ok := s.getCachedInsights(cacheKey); ok {
		metrics.GraphInsightsSnapshotRequests.WithLabelValues("memory").Inc()
		response := cached
		return &response, nil
	}

	if snapshot, ok, err := s.loadInsightSnapshot(ctx, projectID, version); err != nil {
		return nil, err
	} else if ok {
		metrics.GraphInsightsSnapshotRequests.WithLabelValues("database").Inc()
		s.setCachedInsights(cacheKey, snapshot)
		response := snapshot
		return &response, nil
	}

	metrics.GraphInsightsSnapshotRequests.WithLabelValues("build").Inc()
	built, err := s.buildInsightsSnapshot(ctx, projectID, version, cacheKey)
	if err != nil {
		return nil, err
	}
	return &built, nil
}

// GetInsightDrilldown retrieves incoming/outgoing detail for a clicked insight item.
func (s *Service) GetInsightDrilldown(ctx context.Context, projectID, userID uuid.UUID, selector query.InsightSelector) (*GraphInsightDrilldownResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	version, err := s.latestGraphAnalysisVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	cacheKey := fmt.Sprintf("drilldown:%s:%s:%s:%s:%s:%s", projectID.String(), version, selector.Kind, selector.ID, selector.Key, selector.Target)
	if cached, ok := s.getCachedDrilldown(cacheKey); ok {
		response := cached
		return &response, nil
	}

	if s.insightReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	drilldown, err := s.insightReader.InsightDrilldown(ctx, projectID.String(), selector, 12)
	if err != nil {
		return nil, err
	}
	response := GraphInsightDrilldownResponse{
		Kind:     drilldown.Kind,
		Title:    drilldown.Title,
		Subtitle: drilldown.Subtitle,
		Outgoing: mapDrilldownLinks(drilldown.Outgoing),
		Incoming: mapDrilldownLinks(drilldown.Incoming),
	}
	s.setCachedDrilldown(cacheKey, response)
	return &response, nil
}

const (
	graphCacheTTL             = 2 * time.Minute
	graphCacheCleanupInterval = 5 * time.Minute
)

type graphCacheEntry struct {
	response  GraphResponse
	expiresAt time.Time
}

type cardsUaKnowledgeCacheEntry struct {
	response  CardsUaKnowledgeGraphResponse
	expiresAt time.Time
}

type insightsCacheEntry struct {
	response  GraphInsightsResponse
	expiresAt time.Time
}

type drilldownCacheEntry struct {
	response  GraphInsightDrilldownResponse
	expiresAt time.Time
}

func (s *Service) buildProjectVersion(ctx context.Context, projectID uuid.UUID) (string, error) {
	var latestSuccess models.Job
	err := s.db.WithContext(ctx).
		Where("project_id = ? AND status = ?", projectID, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST").
		Limit(1).
		First(&latestSuccess).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return "", err
	}

	version := "none"
	if err == nil && latestSuccess.CompletedAt != nil {
		version = latestSuccess.CompletedAt.UTC().Format(time.RFC3339Nano)
	}

	return version, nil
}

// latestCodeAnalysisVersion 返回该项目最新成功 code_analysis 的 completed_at
// （RFC3339Nano），无则返回空串。与 buildProjectVersion 不同处：按 code_analysis
// 过滤，避免把后置 artifact/hook/layout_rebuild job 的完成时间误当作图谱版本。
func (s *Service) latestCodeAnalysisVersion(ctx context.Context, projectID uuid.UUID) (string, error) {
	var latest models.Job
	err := s.db.WithContext(ctx).
		Where("project_id = ? AND job_type = ? AND status = ?",
			projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST").
		Limit(1).
		First(&latest).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	if latest.CompletedAt == nil {
		return "", nil
	}
	return latest.CompletedAt.UTC().Format(time.RFC3339Nano), nil
}

// latestGraphAnalysisVersion returns the version boundary for Neo4j-derived read models.
// 后置 artifact/hook/layout job 不改变源码知识图谱，不能参与 graph cache key。
func (s *Service) latestGraphAnalysisVersion(ctx context.Context, projectID uuid.UUID) (string, error) {
	version, err := s.latestCodeAnalysisVersion(ctx, projectID)
	if err != nil {
		return "", err
	}
	if strings.TrimSpace(version) == "" {
		return "none", nil
	}
	return version, nil
}

func (s *Service) getCachedGraph(key string) (GraphResponse, bool) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(now)
	entry, ok := s.graphCache[key]
	if !ok || !entry.expiresAt.After(now) {
		return GraphResponse{}, false
	}
	return entry.response, true
}

func (s *Service) setCachedGraph(key string, response GraphResponse) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(now)
	s.graphCache[key] = graphCacheEntry{
		response:  response,
		expiresAt: now.Add(graphCacheTTL),
	}
}

func (s *Service) getCachedCardsUaKnowledge(key string) (CardsUaKnowledgeGraphResponse, bool) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(now)
	entry, ok := s.cardsUaKnowledgeCache[key]
	if !ok || !entry.expiresAt.After(now) {
		return CardsUaKnowledgeGraphResponse{}, false
	}
	return entry.response, true
}

func (s *Service) setCachedCardsUaKnowledge(key string, response CardsUaKnowledgeGraphResponse) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(now)
	if s.cardsUaKnowledgeCache == nil {
		s.cardsUaKnowledgeCache = make(map[string]cardsUaKnowledgeCacheEntry)
	}
	s.cardsUaKnowledgeCache[key] = cardsUaKnowledgeCacheEntry{
		response:  response,
		expiresAt: now.Add(graphCacheTTL),
	}
}

// getCachedCardsUaCode 命中条件：同一 project 且 signature（version/scope/budget/policy）一致。
// 缓存 marshaled bytes + etag（不缓存 Go struct 每次重 marshal），对齐 map GeoJSON body cache。
func (s *Service) getCachedCardsUaCode(pid, signature string) (codeGraphEntry, bool) {
	s.codeGraphMu.RLock()
	defer s.codeGraphMu.RUnlock()
	entry, ok := s.codeGraphCache[pid]
	if !ok || entry.signature != signature {
		return codeGraphEntry{}, false
	}
	return entry, true
}

func (s *Service) setCachedCardsUaCode(pid string, entry codeGraphEntry) {
	s.codeGraphMu.Lock()
	defer s.codeGraphMu.Unlock()
	if s.codeGraphCache == nil {
		s.codeGraphCache = make(map[string]codeGraphEntry)
	}
	s.codeGraphCache[pid] = entry
}

func floatPointerFromAny(v any) *float64 {
	switch n := v.(type) {
	case float64:
		return &n
	case float32:
		f := float64(n)
		return &f
	case int:
		f := float64(n)
		return &f
	case int64:
		f := float64(n)
		return &f
	case json.Number:
		if f, err := n.Float64(); err == nil {
			return &f
		}
	}
	return nil
}

func stringFromAny(v any) string {
	switch value := v.(type) {
	case string:
		return value
	case fmt.Stringer:
		return value.String()
	case nil:
		return ""
	default:
		return fmt.Sprint(value)
	}
}

func (s *Service) getCachedInsights(key string) (GraphInsightsResponse, bool) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(now)
	entry, ok := s.insightsCache[key]
	if !ok || !entry.expiresAt.After(now) {
		return GraphInsightsResponse{}, false
	}
	return entry.response, true
}

func (s *Service) setCachedInsights(key string, response GraphInsightsResponse) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(now)
	s.insightsCache[key] = insightsCacheEntry{
		response:  response,
		expiresAt: now.Add(s.insightsTTL),
	}
}

func (s *Service) getCachedDrilldown(key string) (GraphInsightDrilldownResponse, bool) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(now)
	entry, ok := s.drilldownCache[key]
	if !ok || !entry.expiresAt.After(now) {
		return GraphInsightDrilldownResponse{}, false
	}
	return entry.response, true
}

func (s *Service) setCachedDrilldown(key string, response GraphInsightDrilldownResponse) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(now)
	s.drilldownCache[key] = drilldownCacheEntry{
		response:  response,
		expiresAt: now.Add(graphCacheTTL),
	}
}

func (s *Service) cleanupExpiredLocked(now time.Time) {
	if now.Sub(s.lastCacheCleanup) < graphCacheCleanupInterval {
		return
	}
	for key, entry := range s.graphCache {
		if entry.expiresAt.After(now) {
			continue
		}
		delete(s.graphCache, key)
	}
	for key, entry := range s.cardsUaKnowledgeCache {
		if entry.expiresAt.After(now) {
			continue
		}
		delete(s.cardsUaKnowledgeCache, key)
	}
	for key := range s.insightsCache {
		entry := s.insightsCache[key]
		if entry.expiresAt.After(now) {
			continue
		}
		delete(s.insightsCache, key)
	}
	for key, entry := range s.drilldownCache {
		if entry.expiresAt.After(now) {
			continue
		}
		delete(s.drilldownCache, key)
	}
	for key, entry := range s.catalogSummaryCache {
		if entry.expiresAt.After(now) {
			continue
		}
		delete(s.catalogSummaryCache, key)
	}
	for key := range s.entityRelCache {
		entry := s.entityRelCache[key]
		if entry.expiresAt.After(now) {
			continue
		}
		delete(s.entityRelCache, key)
	}
	s.lastCacheCleanup = now
}

func (s *Service) loadAccessibleProject(ctx context.Context, projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}
	if !assets.CanRead(userID, project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return nil, ErrNotAuthorized
	}
	return &project, nil
}

func (s *Service) loadOwnedProject(ctx context.Context, projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}
	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(project.OwnerID)) {
		return nil, ErrNotAuthorized
	}
	return &project, nil
}

func (s *Service) loadInsightSnapshot(ctx context.Context, projectID uuid.UUID, version string) (GraphInsightsResponse, bool, error) {
	var snapshot models.GraphInsightSnapshot
	err := s.db.WithContext(ctx).
		Where("project_id = ? AND version = ?", projectID, version).
		First(&snapshot).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return GraphInsightsResponse{}, false, nil
		}
		return GraphInsightsResponse{}, false, err
	}
	var response GraphInsightsResponse
	if err := json.Unmarshal([]byte(snapshot.Payload), &response); err != nil {
		return GraphInsightsResponse{}, false, err
	}
	return response, true, nil
}

func (s *Service) saveInsightSnapshot(ctx context.Context, projectID uuid.UUID, version string, response GraphInsightsResponse) error {
	payload, err := json.Marshal(response)
	if err != nil {
		return err
	}

	snapshot := models.GraphInsightSnapshot{
		ProjectID: projectID,
		Version:   version,
		Payload:   string(payload),
		BuiltAt:   time.Now().UTC(),
	}

	return s.db.WithContext(ctx).
		Where("project_id = ? AND version = ?", projectID, version).
		Assign(snapshot).
		FirstOrCreate(&snapshot).Error
}

func (s *Service) persistInsightSnapshot(projectID uuid.UUID, version string, response GraphInsightsResponse) error {
	persistCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return s.saveInsightSnapshot(persistCtx, projectID, version, response)
}

func (s *Service) runInsightsPrewarmLoop(ctx context.Context) {
	ticker := time.NewTicker(s.prewarmInterval)
	defer ticker.Stop()

	s.prewarmRecentProjects(ctx)

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.prewarmRecentProjects(ctx)
		}
	}
}

func (s *Service) prewarmRecentProjects(ctx context.Context) {
	projectIDs, err := s.listRecentSuccessfulProjects(ctx, s.prewarmProjects)
	if err != nil {
		slog.Warn("failed to list recent successful projects for graph insights prewarm", "error", err)
		return
	}
	for _, projectID := range projectIDs {
		version, err := s.buildProjectVersion(ctx, projectID)
		if err != nil || version == "none" {
			continue
		}
		if _, err := s.getProjectInsightsSnapshot(ctx, projectID, version); err != nil {
			slog.Warn("graph insights prewarm failed", "project_id", projectID, "version", version, "error", err)
		}
	}
}

func (s *Service) listRecentSuccessfulProjects(ctx context.Context, limit int) ([]uuid.UUID, error) {
	if limit <= 0 {
		return nil, nil
	}
	type row struct {
		ProjectID uuid.UUID
	}
	rows := make([]row, 0, limit)
	err := s.db.WithContext(ctx).
		Model(&models.Job{}).
		Select("project_id").
		Where("status = ?", models.JobStatusSuccess).
		Group("project_id").
		Order("max(completed_at) DESC").
		Limit(limit).
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	result := make([]uuid.UUID, 0, len(rows))
	for _, row := range rows {
		result = append(result, row.ProjectID)
	}
	return result, nil
}

func (s *Service) buildInsightsSnapshot(ctx context.Context, projectID uuid.UUID, version string, cacheKey string) (GraphInsightsResponse, error) {
	built, err, _ := s.snapshotGroup.Do(cacheKey, func() (any, error) {
		if cached, ok := s.getCachedInsights(cacheKey); ok {
			return cached, nil
		}
		if snapshot, ok, err := s.loadInsightSnapshot(ctx, projectID, version); err != nil {
			return GraphInsightsResponse{}, err
		} else if ok {
			s.setCachedInsights(cacheKey, snapshot)
			return snapshot, nil
		}

		start := time.Now()
		if s.insightReader == nil {
			metrics.GraphInsightsBuildDuration.WithLabelValues("error").Observe(time.Since(start).Seconds())
			return GraphInsightsResponse{}, ErrGraphReadModelNotConfigured
		}
		insights, err := s.insightReader.ProjectInsights(ctx, projectID.String(), 5)
		if err != nil {
			metrics.GraphInsightsBuildDuration.WithLabelValues("error").Observe(time.Since(start).Seconds())
			return GraphInsightsResponse{}, err
		}

		response := GraphInsightsResponse{
			Summary: GraphInsightsSummary{
				Packages:   insights.Summary.Packages,
				Functions:  insights.Summary.Functions,
				Methods:    insights.Summary.Methods,
				Calls:      insights.Summary.Calls,
				References: insights.Summary.References,
				Reads:      insights.Summary.Reads,
				Writes:     insights.Summary.Writes,
			},
			HotLibraries:      mapHotspotItems(insights.HotLibraries),
			HotPackages:       mapHotspotItems(insights.HotPackages),
			HotFiles:          mapHotspotItems(insights.HotFiles),
			HotFunctions:      mapHotspotItems(insights.HotFunctions),
			CrossPackageCalls: mapCallPairs(insights.CrossPackageCalls),
			EntryFunctions:    mapHotspotItems(insights.EntryFunctions),
			CyclicPackages:    mapCycles(insights.CyclicPackages),
		}
		if err := s.persistInsightSnapshot(projectID, version, response); err != nil {
			slog.Warn("failed to persist graph insights snapshot", "project_id", projectID, "version", version, "error", err)
		}
		s.setCachedInsights(cacheKey, response)
		metrics.GraphInsightsBuildDuration.WithLabelValues("success").Observe(time.Since(start).Seconds())
		return response, nil
	})
	if err != nil {
		return GraphInsightsResponse{}, err
	}
	return built.(GraphInsightsResponse), nil
}

func mapHotspotItems(items []query.HotspotItem) []GraphHotspotItem {
	result := make([]GraphHotspotItem, 0, len(items))
	for _, item := range items {
		result = append(result, GraphHotspotItem{
			ID:            item.ID,
			Name:          item.Name,
			QualifiedName: item.QualifiedName,
			File:          item.File,
			NodeType:      item.NodeType,
			EntityCount:   item.EntityCount,
			IncomingCalls: item.IncomingCalls,
			OutgoingCalls: item.OutgoingCalls,
			References:    item.References,
			Score:         item.Score,
		})
	}
	return result
}

func mapCallPairs(items []query.CallPairItem) []GraphCallPairItem {
	result := make([]GraphCallPairItem, 0, len(items))
	for _, item := range items {
		result = append(result, GraphCallPairItem{
			Source: item.Source,
			Target: item.Target,
			Calls:  item.Calls,
			Score:  item.Score,
		})
	}
	return result
}

func mapCycles(items []query.CycleItem) []GraphCycleItem {
	result := make([]GraphCycleItem, 0, len(items))
	for _, item := range items {
		result = append(result, GraphCycleItem{
			Left:       item.Left,
			Right:      item.Right,
			CallsLeft:  item.CallsLeft,
			CallsRight: item.CallsRight,
			Score:      item.Score,
		})
	}
	return result
}

// --- Catalog service methods ---

// GetCatalogSummary returns per-type entity counts for a project.
func (s *Service) GetCatalogSummary(ctx context.Context, projectID, userID uuid.UUID) (*CatalogSummaryResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	version, err := s.buildProjectVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	cacheKey := fmt.Sprintf("catalog_summary:%s:%s", projectID.String(), version)

	if cached, ok := s.getCachedCatalogSummary(cacheKey); ok {
		return &cached, nil
	}

	if s.catalogReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	counts, err := s.catalogReader.CatalogSummary(ctx, projectID.String())
	if err != nil {
		return nil, err
	}

	total := 0
	apiCounts := make([]CatalogTypeCount, 0, len(counts))
	for _, c := range counts {
		apiCounts = append(apiCounts, CatalogTypeCount{Type: c.Type, Count: c.Count})
		total += c.Count
	}
	response := CatalogSummaryResponse{Counts: apiCounts, Total: total}
	s.setCachedCatalogSummary(cacheKey, response)
	return &response, nil
}

// GetCatalogEntities returns a paginated list of entities for a given type.
func (s *Service) GetCatalogEntities(ctx context.Context, projectID, userID uuid.UUID, entityType string, page, pageSize int, search string) (*CatalogEntitiesResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	if !vocabulary.IsCatalogEntityLabel(entityType) {
		return nil, fmt.Errorf("unsupported entity type: %s", entityType)
	}
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	if s.catalogReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	items, total, err := s.catalogReader.CatalogEntities(ctx, projectID.String(), entityType, page, pageSize, search)
	if err != nil {
		return nil, err
	}

	apiItems := make([]CatalogEntity, 0, len(items))
	for _, item := range items {
		apiItems = append(apiItems, CatalogEntity{
			ElementID:     item.ElementID,
			Name:          item.Name,
			QualifiedName: item.QualifiedName,
			File:          item.File,
			StartLine:     item.StartLine,
			EndLine:       item.EndLine,
			Properties:    item.Properties,
		})
	}

	return &CatalogEntitiesResponse{
		Type:     entityType,
		Items:    apiItems,
		Total:    total,
		Page:     page,
		PageSize: pageSize,
	}, nil
}

// GetEntityRelations returns an entity and all its relationships.
func (s *Service) GetEntityRelations(ctx context.Context, projectID, userID uuid.UUID, elementID string) (*EntityRelationsResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	version, err := s.buildProjectVersion(ctx, projectID)
	if err != nil {
		return nil, err
	}
	cacheKey := fmt.Sprintf("entity_rel:%s:%s:%s", projectID.String(), version, elementID)

	if cached, ok := s.getCachedEntityRelations(cacheKey); ok {
		return &cached, nil
	}

	if s.catalogReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	entity, relations, err := s.catalogReader.EntityRelations(ctx, projectID.String(), elementID, 100)
	if err != nil {
		return nil, err
	}

	apiRelations := make([]EntityRelation, 0, len(relations))
	for _, r := range relations {
		apiRelations = append(apiRelations, EntityRelation{
			Direction:           r.Direction,
			RelationType:        r.RelationType,
			TargetElementID:     r.TargetElementID,
			TargetName:          r.TargetName,
			TargetQualifiedName: r.TargetQualifiedName,
			TargetType:          r.TargetType,
			TargetFile:          r.TargetFile,
		})
	}

	response := EntityRelationsResponse{
		Entity: CatalogEntityDetail{
			ElementID:     entity.ElementID,
			Name:          entity.Name,
			QualifiedName: entity.QualifiedName,
			Type:          entity.Type,
			File:          entity.File,
			StartLine:     entity.StartLine,
			EndLine:       entity.EndLine,
			Properties:    entity.Properties,
		},
		Relations: apiRelations,
	}
	s.setCachedEntityRelations(cacheKey, response)
	return &response, nil
}

// --- Catalog cache helpers ---

type catalogSummaryCacheEntry struct {
	response  CatalogSummaryResponse
	expiresAt time.Time
}

type entityRelCacheEntry struct {
	response  EntityRelationsResponse
	expiresAt time.Time
}

func (s *Service) getCachedCatalogSummary(key string) (CatalogSummaryResponse, bool) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, ok := s.catalogSummaryCache[key]
	if !ok || !entry.expiresAt.After(now) {
		return CatalogSummaryResponse{}, false
	}
	return entry.response, true
}

func (s *Service) setCachedCatalogSummary(key string, response CatalogSummaryResponse) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.catalogSummaryCache[key] = catalogSummaryCacheEntry{
		response:  response,
		expiresAt: now.Add(s.insightsTTL),
	}
}

func (s *Service) getCachedEntityRelations(key string) (EntityRelationsResponse, bool) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, ok := s.entityRelCache[key]
	if !ok || !entry.expiresAt.After(now) {
		return EntityRelationsResponse{}, false
	}
	return entry.response, true
}

func (s *Service) setCachedEntityRelations(key string, response EntityRelationsResponse) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.entityRelCache[key] = entityRelCacheEntry{
		response:  response,
		expiresAt: now.Add(graphCacheTTL),
	}
}

func mapDrilldownLinks(items []query.DrilldownLink) []GraphDrilldownLink {
	result := make([]GraphDrilldownLink, 0, len(items))
	for _, item := range items {
		result = append(result, GraphDrilldownLink{
			ID:            item.ID,
			Name:          item.Name,
			QualifiedName: item.QualifiedName,
			File:          item.File,
			NodeType:      item.NodeType,
			Calls:         item.Calls,
		})
	}
	return result
}

// --- File Graph ---

// GetFileGraph returns entities and relationships scoped to a specific file.
func (s *Service) GetFileGraph(ctx context.Context, projectID, userID uuid.UUID, filePath string) (*FileGraphResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	if s.fileGraphReader == nil {
		return nil, ErrGraphReadModelNotConfigured
	}
	result, err := s.fileGraphReader.FileGraph(ctx, projectID.String(), filePath, 50)
	if err != nil {
		return nil, err
	}

	return &FileGraphResponse{
		Nodes:         result.Nodes,
		Edges:         result.Edges,
		FilePath:      result.FilePath,
		InternalCount: result.InternalCount,
		ExternalCount: result.ExternalCount,
		Truncated:     result.Truncated,
	}, nil
}

const maxGraphMapInsightContextBytes = 64 * 1024

// GetMapEntityInsight lazily generates and caches a short explanation for one
// package/file/symbol selected in the city-map UI.
func (s *Service) GetMapEntityInsight(ctx context.Context, projectID, userID uuid.UUID, req GraphMapInsightRequest) (*GraphMapInsightResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	kind := strings.TrimSpace(req.Kind)
	key := strings.TrimSpace(req.Key)
	title := strings.TrimSpace(req.Title)
	if kind != "package" && kind != "file" && kind != "symbol" {
		return nil, ErrGraphMapInsightInvalidRequest
	}
	if key == "" {
		return nil, ErrGraphMapInsightInvalidRequest
	}
	contextJSON, err := normalizeMapInsightContext(req.Context)
	if err != nil {
		return nil, err
	}
	sum := sha256.Sum256(contextJSON)
	contextHash := fmt.Sprintf("%x", sum[:])

	if !req.Refresh && s.db != nil {
		var cached models.GraphMapEntityInsight
		err := s.db.WithContext(ctx).
			Where("project_id = ? AND entity_kind = ? AND entity_key = ? AND context_hash = ?", projectID, kind, key, contextHash).
			First(&cached).Error
		if err == nil {
			return graphMapInsightResponse(cached, true), nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
	}

	answer, source, modelName, genErr := s.generateMapEntityInsight(ctx, kind, key, title, contextJSON)
	errMsg := ""
	if genErr != nil {
		errMsg = genErr.Error()
	}
	now := time.Now().UTC()
	rec := models.GraphMapEntityInsight{
		ID:           uuid.New(),
		ProjectID:    projectID,
		EntityKind:   kind,
		EntityKey:    key,
		ContextHash:  contextHash,
		Title:        title,
		ContextJSON:  string(contextJSON),
		Answer:       answer,
		Source:       source,
		ModelName:    modelName,
		ErrorMessage: errMsg,
		GeneratedAt:  now,
	}
	if s.db != nil {
		assign := models.GraphMapEntityInsight{
			Title:        title,
			ContextJSON:  string(contextJSON),
			Answer:       answer,
			Source:       source,
			ModelName:    modelName,
			ErrorMessage: errMsg,
			GeneratedAt:  now,
		}
		if err := s.db.WithContext(ctx).
			Where("project_id = ? AND entity_kind = ? AND entity_key = ? AND context_hash = ?", projectID, kind, key, contextHash).
			Assign(assign).
			FirstOrCreate(&rec).Error; err != nil {
			return nil, err
		}
	}
	return graphMapInsightResponse(rec, false), nil
}

func normalizeMapInsightContext(raw json.RawMessage) ([]byte, error) {
	if len(raw) == 0 {
		return []byte("{}"), nil
	}
	if len(raw) > maxGraphMapInsightContextBytes {
		return nil, ErrGraphMapInsightContextTooLarge
	}
	if !json.Valid(raw) {
		return nil, ErrGraphMapInsightInvalidRequest
	}
	var buf bytes.Buffer
	if err := json.Compact(&buf, raw); err != nil {
		return nil, ErrGraphMapInsightInvalidRequest
	}
	if buf.Len() > maxGraphMapInsightContextBytes {
		return nil, ErrGraphMapInsightContextTooLarge
	}
	return buf.Bytes(), nil
}

func (s *Service) generateMapEntityInsight(ctx context.Context, kind, key, title string, contextJSON []byte) (answer, source, modelName string, genErr error) {
	if s.llmProvider == nil || !s.llmProvider.Available() {
		return fallbackMapEntityInsight(kind, key, title, contextJSON), "fallback", "", nil
	}
	systemPrompt := `你是资深软件架构分析助手。用户点击了代码地图中的一个 package、file 或 symbol。请只基于提供的 JSON 上下文，用新加坡中文输出简洁说明。

要求：
- 先说明这个实体是什么、规模和位置。
- 如果上下文里有 relations/pathExplanations，必须逐条解释每条路径或边。
- 不要编造 JSON 中不存在的调用或文件。
- 输出 200 到 500 字，使用短段落和项目符号。`
	userPrompt := fmt.Sprintf("实体类型：%s\n实体 key：%s\n标题：%s\n\n上下文 JSON：\n%s", kind, key, title, string(contextJSON))
	result, err := s.llmProvider.Complete(ctx, generation.CompletionRequest{
		Model:        s.llmModel,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
		MaxTokens:    900,
	})
	if err != nil {
		return fallbackMapEntityInsight(kind, key, title, contextJSON), "fallback", "", err
	}
	content := strings.TrimSpace(result.Content)
	if content == "" {
		return fallbackMapEntityInsight(kind, key, title, contextJSON), "fallback", result.Model, errors.New("empty LLM response")
	}
	model := result.Model
	if model == "" {
		model = s.llmModel
	}
	return content, "llm", model, nil
}

func fallbackMapEntityInsight(kind, key, title string, contextJSON []byte) string {
	var ctx map[string]any
	_ = json.Unmarshal(contextJSON, &ctx)
	display := title
	if display == "" {
		display = key
	}
	var sb strings.Builder
	fmt.Fprintf(&sb, "### 概览\n%s `%s` 已根据当前地图上下文加载。\n", mapEntityKindLabel(kind), display)
	if summary, ok := ctx["summary"].(string); ok && strings.TrimSpace(summary) != "" {
		fmt.Fprintf(&sb, "\n%s\n", strings.TrimSpace(summary))
	}
	if facts, ok := ctx["facts"].([]any); ok && len(facts) > 0 {
		sb.WriteString("\n### 关键信息\n")
		for _, item := range facts {
			if text := strings.TrimSpace(fmt.Sprint(item)); text != "" {
				fmt.Fprintf(&sb, "- %s\n", text)
			}
		}
	}
	if rels, ok := ctx["relations"].([]any); ok && len(rels) > 0 {
		sb.WriteString("\n### 关系路径\n")
		for _, rel := range rels {
			if m, ok := rel.(map[string]any); ok {
				from := strings.TrimSpace(fmt.Sprint(m["from"]))
				to := strings.TrimSpace(fmt.Sprint(m["to"]))
				typ := strings.TrimSpace(fmt.Sprint(m["type"]))
				dir := strings.TrimSpace(fmt.Sprint(m["direction"]))
				explain := strings.TrimSpace(fmt.Sprint(m["explanation"]))
				if explain == "" {
					explain = mapRelationExplanation(typ, dir)
				}
				if from != "" || to != "" || typ != "" {
					fmt.Fprintf(&sb, "- %s --%s--> %s：%s\n", fallbackDash(from), fallbackDash(typ), fallbackDash(to), explain)
				}
			}
		}
	}
	sb.WriteString("\n当前环境未使用大模型生成，以上为确定性说明；后续配置模型后会自动缓存模型解释。")
	return strings.TrimSpace(sb.String())
}

func graphMapInsightResponse(rec models.GraphMapEntityInsight, cached bool) *GraphMapInsightResponse {
	generatedAt := ""
	if !rec.GeneratedAt.IsZero() {
		generatedAt = rec.GeneratedAt.UTC().Format(time.RFC3339)
	}
	return &GraphMapInsightResponse{
		Kind:        rec.EntityKind,
		Key:         rec.EntityKey,
		Title:       rec.Title,
		Answer:      rec.Answer,
		Source:      rec.Source,
		Model:       rec.ModelName,
		Cached:      cached,
		ContextHash: rec.ContextHash,
		GeneratedAt: generatedAt,
		Error:       rec.ErrorMessage,
	}
}

func mapEntityKindLabel(kind string) string {
	switch kind {
	case "package":
		return "包块"
	case "file":
		return "文件"
	case "symbol":
		return "符号"
	default:
		return "实体"
	}
}

func mapRelationExplanation(relType, direction string) string {
	switch relType {
	case "CALLS":
		if direction == "in" {
			return "另一端符号会调用当前符号，代表当前符号是被依赖或被复用的一端。"
		}
		return "当前符号会调用另一端符号，代表执行流或职责委托从当前符号流向对方。"
	case "RETURNS":
		return "这条边表示函数或方法的返回类型与另一端符号有关。"
	case "IMPLEMENTS":
		return "这条边表示当前类型或方法与接口实现关系有关。"
	case "EMBEDS":
		return "这条边表示类型内嵌或组合关系。"
	default:
		return "这条边表示两个符号之间存在图谱关系。"
	}
}

func fallbackDash(v string) string {
	if strings.TrimSpace(v) == "" || v == "<nil>" {
		return "-"
	}
	return v
}

// --- Cypher Query & QA ---

// ExecuteQuery runs a user-provided Cypher query.
func (s *Service) ExecuteQuery(ctx context.Context, projectID, userID uuid.UUID, cypher string) (*CypherQueryResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	result, err := s.rawCypher(ctx, projectID.String(), cypher, 200)
	if err != nil {
		return nil, err
	}

	return &CypherQueryResponse{
		Columns:   result.Columns,
		Rows:      result.Rows,
		TotalRows: result.TotalRows,
		Cypher:    cypher,
	}, nil
}

// AskQuestion handles LLM-based Q&A using the unified loop when available,
// otherwise the RAG pipeline (if available) or fallback text-to-Cypher.
func (s *Service) AskQuestion(ctx context.Context, projectID, userID uuid.UUID, question string, history []generation.Message) (*QAResponse, error) {
	return s.AskQuestionWithConversation(ctx, projectID, userID, question, "", history)
}

func (s *Service) AskQuestionWithConversation(ctx context.Context, projectID, userID uuid.UUID, question, conversationID string, history []generation.Message) (*QAResponse, error) {
	if s.unifiedQAActive() {
		return s.askQuestionUnifiedJSON(ctx, projectID, userID, question, conversationID)
	}
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	// The bespoke agentic QA pipeline was retired (ADR 0016 Step 5); the unified
	// loop owns streaming QA. Non-streaming AskQuestion (used by the query page's
	// text-to-Cypher) goes RAG pipeline (if wired) → dedicated text-to-Cypher.
	if s.ragPipeline != nil {
		return s.askQuestionRAG(ctx, projectID, question, history)
	}
	return s.askQuestionCypherOnly(ctx, projectID, question, history)
}

func (s *Service) askQuestionUnifiedJSON(ctx context.Context, projectID, userID uuid.UUID, question, conversationID string) (*QAResponse, error) {
	resp := &QAResponse{}
	eventCb := func(event rag.QAEvent) {
		switch event.Type {
		case "conversation":
			if cid, ok := eventDataString(event.Data, "conversation_id"); ok {
				resp.ConversationID = cid
			}
		case "delta":
			if content, ok := eventDataRawString(event.Data, "content"); ok {
				resp.Answer += content
			}
		case "done":
			foldQADone(resp, event.Data)
		case "retrieval":
			foldQARetrieval(resp, event.Data)
		case "graph":
			foldQAGraph(resp, event.Data)
		case "pipeline":
			foldQAPipeline(resp, event.Data)
		case "error":
			if msg, ok := eventDataString(event.Data, "error"); ok {
				resp.Error = msg
			}
		}
	}
	if _, err := s.AskQuestionStreamUnified(ctx, projectID, userID, question, conversationID, nil, eventCb); err != nil {
		return nil, err
	}
	if resp.Error != "" && resp.Answer == "" && resp.Cypher == "" && len(resp.Columns) == 0 {
		return nil, errors.New(resp.Error)
	}
	return resp, nil
}

func eventDataString(data any, key string) (string, bool) {
	if m, ok := data.(map[string]string); ok {
		v := strings.TrimSpace(m[key])
		return v, v != ""
	}
	if m, ok := data.(map[string]any); ok {
		v, ok := m[key].(string)
		v = strings.TrimSpace(v)
		return v, ok && v != ""
	}
	return "", false
}

func eventDataRawString(data any, key string) (string, bool) {
	if m, ok := data.(map[string]string); ok {
		v, ok := m[key]
		return v, ok && v != ""
	}
	if m, ok := data.(map[string]any); ok {
		v, ok := m[key].(string)
		return v, ok && v != ""
	}
	return "", false
}

func foldQADone(resp *QAResponse, data any) {
	m, ok := data.(map[string]any)
	if !ok {
		return
	}
	if v, ok := m["cypher"].(string); ok {
		resp.Cypher = v
	}
	if v, ok := m["error"].(string); ok {
		resp.Error = v
	}
	if v, ok := intFromAny(m["total_rows"]); ok {
		resp.TotalRows = v
	}
	if raw, ok := m["columns"]; ok {
		_ = decodeJSONShape(raw, &resp.Columns)
	}
	if raw, ok := m["rows"]; ok {
		_ = decodeJSONShape(raw, &resp.Rows)
	}
}

func foldQARetrieval(resp *QAResponse, data any) {
	m, ok := data.(map[string]any)
	if !ok {
		return
	}
	if raw, ok := m["sources"]; ok {
		_ = decodeJSONShape(raw, &resp.Sources)
	}
}

func foldQAGraph(resp *QAResponse, data any) {
	var graph QAGraphData
	if err := decodeJSONShape(data, &graph); err == nil && len(graph.Nodes) > 0 {
		resp.Graph = &graph
	}
}

func foldQAPipeline(resp *QAResponse, data any) {
	var pipeline rag.PipelineMetadata
	if err := decodeJSONShape(data, &pipeline); err == nil {
		resp.Pipeline = &pipeline
	}
}

func intFromAny(v any) (int, bool) {
	switch n := v.(type) {
	case int:
		return n, true
	case int64:
		return int(n), true
	case float64:
		return int(n), true
	case json.Number:
		i, err := n.Int64()
		return int(i), err == nil
	default:
		return 0, false
	}
}

func decodeJSONShape(in any, out any) error {
	raw, err := json.Marshal(in)
	if err != nil {
		return err
	}
	return json.Unmarshal(raw, out)
}

// askQuestionRAG uses the full RAG pipeline for answering (fallback when agent not available).
func (s *Service) askQuestionRAG(ctx context.Context, projectID uuid.UUID, question string, history []generation.Message) (*QAResponse, error) {
	result, err := s.ragPipeline.Answer(ctx, projectID.String(), question, history)
	if err != nil {
		return nil, fmt.Errorf("RAG pipeline failed: %w", err)
	}

	pipelineMeta := &result.Pipeline
	resp := &QAResponse{
		Answer:   result.Answer,
		Cypher:   result.Cypher,
		Pipeline: pipelineMeta,
	}

	// Convert sources
	for _, src := range result.Sources {
		resp.Sources = append(resp.Sources, QASource{
			Name:          src.Name,
			QualifiedName: src.QualifiedName,
			EntityType:    src.EntityType,
			File:          src.File,
			StartLine:     src.StartLine,
			EndLine:       src.EndLine,
			Score:         src.Score,
			Source:        src.Source,
		})
	}

	// If we got a Cypher query, sanitize and execute it
	if result.Cypher != "" {
		cypher := sanitizeGeneratedCypher(result.Cypher)
		resp.Cypher = cypher
		queryResult, err := s.rawCypher(ctx, projectID.String(), cypher, 200)
		if err != nil {
			slog.Warn("RAG Cypher execution failed", "cypher", cypher, "error", err)
			resp.Error = formatCypherError(err)
		} else {
			resp.Columns = queryResult.Columns
			resp.Rows = queryResult.Rows
			resp.TotalRows = queryResult.TotalRows
		}
	}

	// Enrich with graph data from sources
	s.enrichResponseWithGraph(ctx, projectID.String(), resp)

	return resp, nil
}

// askQuestionCypherOnly is the legacy text-to-Cypher QA (used when RAG pipeline is not configured).
func (s *Service) askQuestionCypherOnly(ctx context.Context, projectID uuid.UUID, question string, history []generation.Message) (*QAResponse, error) {
	if s.llmProvider == nil || !s.llmProvider.Available() {
		return nil, fmt.Errorf("LLM provider is not configured")
	}

	schema := s.graphSchemaForQA(ctx, projectID.String())

	systemPrompt := buildQASystemPrompt(schema)

	result, err := s.llmProvider.Complete(ctx, generation.CompletionRequest{
		Model:        s.llmModel,
		SystemPrompt: systemPrompt,
		UserPrompt:   question,
		History:      history,
	})
	if err != nil {
		return nil, fmt.Errorf("LLM completion failed: %w", err)
	}

	cypher := sanitizeGeneratedCypher(extractCypherFromResponse(result.Content))
	answer := extractAnswerFromResponse(result.Content)

	resp := &QAResponse{
		Answer: answer,
		Cypher: cypher,
	}

	if cypher != "" {
		queryResult, err := s.rawCypher(ctx, projectID.String(), cypher, 200)
		if err != nil {
			slog.Warn("QA Cypher execution failed", "cypher", cypher, "error", err)
			resp.Error = formatCypherError(err)
		} else {
			resp.Columns = queryResult.Columns
			resp.Rows = queryResult.Rows
			resp.TotalRows = queryResult.TotalRows
		}
	}

	return resp, nil
}

func (s *Service) graphSchemaForQA(ctx context.Context, projectID string) string {
	if s.schemaReader == nil {
		slog.Warn("graph schema reader is not configured; using fallback QA schema")
		return "Schema unavailable"
	}
	schema, err := s.schemaReader.GraphSchema(ctx, projectID)
	if err != nil {
		slog.Warn("failed to get graph schema for QA", "error", err)
		return "Schema unavailable"
	}
	if strings.TrimSpace(schema) == "" {
		return "Schema unavailable"
	}
	return schema
}

// askQuestionCypherOnlyStream is the streaming envelope around askQuestionCypherOnly. It
// is the unified-loop path's last-resort fallback (parity with the legacy AskQuestion
// priority chain agentQA > ragPipeline > askQuestionCypherOnly, service.go:972-989): when
// the unified runner cannot start a turn, QA must still answer rather than dead-end. It
// reuses the exact text-to-Cypher logic above (no re-implementation), then adapts the
// resulting QAResponse onto the QA SSE contract (delta + done with cypher table).
func (s *Service) askQuestionCypherOnlyStream(
	ctx context.Context,
	projectID uuid.UUID,
	question string,
	tokenCb generation.StreamCallback,
	eventCb rag.QAEventCallback,
) error {
	resp, err := s.askQuestionCypherOnly(ctx, projectID, question, nil)
	if err != nil {
		return err
	}
	if resp.Answer != "" {
		if eventCb != nil {
			eventCb(rag.QAEvent{Type: "delta", Data: map[string]string{"content": resp.Answer}})
		}
		if tokenCb != nil {
			tokenCb(resp.Answer, false)
		}
	}
	done := map[string]any{}
	if resp.Cypher != "" {
		done["cypher"] = resp.Cypher
	}
	if len(resp.Columns) > 0 {
		done["columns"] = resp.Columns
		done["rows"] = resp.Rows
		done["total_rows"] = resp.TotalRows
	}
	if resp.Error != "" {
		done["error"] = resp.Error
	}
	if eventCb != nil {
		eventCb(rag.QAEvent{Type: "done", Data: done})
	}
	if tokenCb != nil {
		tokenCb("", true)
	}
	return nil
}

// enrichResponseWithGraph populates resp.Graph by building a subgraph
// from the QA sources (entities referenced in the answer).
func (s *Service) enrichResponseWithGraph(ctx context.Context, projectID string, resp *QAResponse) {
	if len(resp.Sources) == 0 {
		return
	}
	// Collect unique entity IDs from sources
	idSet := make(map[string]bool)
	var entityIDs []string
	for _, src := range resp.Sources {
		// Source Name is used as a lookup key; we need element IDs
		// The QASource doesn't carry element ID, so we'll try to use
		// qualified_name-based lookup. But if we have enough sources,
		// skip graph enrichment to avoid expensive queries.
		if src.Name != "" {
			idSet[src.Name] = true
		}
	}
	if len(idSet) < 2 {
		return // Need at least 2 entities to form a meaningful graph
	}
	if s.browseReader == nil {
		slog.Warn("graph browse reader is not configured; skipping QA graph enrichment")
		return
	}

	// Try to find entities by their names and get their element IDs
	entityIDs = make([]string, 0, len(idSet))
	for name := range idSet {
		entityIDs = append(entityIDs, name)
	}
	sort.Strings(entityIDs)

	// Use a name-based subgraph query instead of element ID
	graphData, err := s.browseReader.SubgraphByNames(ctx, projectID, entityIDs)
	if err != nil {
		slog.Warn("failed to enrich QA response with graph", "error", err)
		return
	}
	if graphData != nil && len(graphData.Nodes) > 0 {
		resp.Graph = &QAGraphData{
			Nodes: graphData.Nodes,
			Edges: graphData.Edges,
		}
	}
}

// ExplainGraph generates an LLM explanation for a subgraph.
// It streams tokens via tokenCb if non-nil.
func (s *Service) ExplainGraph(ctx context.Context, req ExplainRequest, tokenCb generation.StreamCallback) (string, error) {
	if s.llmProvider == nil || !s.llmProvider.Available() {
		return "", fmt.Errorf("LLM provider is not configured")
	}

	// Build a structured prompt from the subgraph
	locale := req.Locale
	if locale == "" {
		locale = "zh"
	}

	var sb strings.Builder
	sb.WriteString("## Subgraph to Analyze\n\n")
	fmt.Fprintf(&sb, "### Nodes (%d)\n", len(req.Nodes))
	for _, n := range req.Nodes {
		pkg := n.Package
		if pkg == "" {
			pkg = "unknown"
		}
		fmt.Fprintf(&sb, "- [%s] %s (package: %s)\n", n.Type, n.Name, pkg)
	}
	fmt.Fprintf(&sb, "\n### Edges (%d)\n", len(req.Edges))
	// Build name lookup
	nameMap := make(map[string]string)
	for _, n := range req.Nodes {
		nameMap[n.ID] = n.Name
	}
	for _, e := range req.Edges {
		srcName := nameMap[e.Source]
		if srcName == "" {
			srcName = e.Source
		}
		tgtName := nameMap[e.Target]
		if tgtName == "" {
			tgtName = e.Target
		}
		fmt.Fprintf(&sb, "- %s -[%s]-> %s\n", srcName, e.Type, tgtName)
	}

	langInstr := "请用中文回答。"
	if locale == "en" {
		langInstr = "Please answer in English."
	}

	systemPrompt := fmt.Sprintf(`You are a senior software architect analyzing a code knowledge graph.
Given the subgraph below, provide a concise but insightful analysis covering:

1. **Architecture Summary** — What is the overall structure? What are the key modules/components?
2. **Key Relationships** — What are the most important data flows and call chains?
3. **Risk Points** — Are there high coupling, circular dependencies, god objects, or other code smells?
4. **Design Patterns** — What design patterns can you identify (if any)?

Keep the analysis concise (under 500 words). Use bullet points. %s`, langInstr)

	// Try streaming first
	if sp, ok := s.llmProvider.(generation.StreamingProvider); ok && tokenCb != nil {
		err := sp.CompleteStream(ctx, generation.CompletionRequest{
			Model:        s.llmModel,
			SystemPrompt: systemPrompt,
			UserPrompt:   sb.String(),
		}, tokenCb)
		if err != nil {
			return "", fmt.Errorf("explain stream failed: %w", err)
		}
		return "", nil // content delivered via callback
	}

	// Fallback to non-streaming
	result, err := s.llmProvider.Complete(ctx, generation.CompletionRequest{
		Model:        s.llmModel,
		SystemPrompt: systemPrompt,
		UserPrompt:   sb.String(),
	})
	if err != nil {
		return "", fmt.Errorf("explain completion failed: %w", err)
	}
	return result.Content, nil
}

var cypherBlockRe = regexp.MustCompile("(?s)```(?:cypher)?\\s*\\n?(.*?)\\n?```")

func extractCypherFromResponse(content string) string {
	matches := cypherBlockRe.FindStringSubmatch(content)
	if len(matches) >= 2 {
		return strings.TrimSpace(matches[1])
	}
	return ""
}

func extractAnswerFromResponse(content string) string {
	// Remove the cypher code block from the answer
	answer := cypherBlockRe.ReplaceAllString(content, "")
	return strings.TrimSpace(answer)
}

// sanitizeGeneratedCypher validates and normalizes LLM-generated Cypher before execution.
// It enforces LIMIT to prevent runaway queries and formats Neo4j errors for users.
func sanitizeGeneratedCypher(cypher string) string {
	if cypher == "" {
		return cypher
	}
	upper := strings.ToUpper(cypher)
	// Enforce LIMIT if missing
	if !strings.Contains(upper, "LIMIT") {
		cypher = strings.TrimRight(cypher, " \t\n;") + "\nLIMIT 50"
	}
	return cypher
}

// formatCypherError converts raw Neo4j error messages into user-friendly Chinese messages.
func formatCypherError(err error) string {
	msg := err.Error()
	if strings.Contains(msg, "SyntaxError") || strings.Contains(msg, "Invalid input") {
		return "生成的查询语句存在语法错误，请尝试换一种方式提问"
	}
	if strings.Contains(msg, "not found") || strings.Contains(msg, "unknown") {
		return "查询引用了不存在的标签或属性，请尝试换一种方式提问"
	}
	if strings.Contains(msg, "timeout") || strings.Contains(msg, "deadline") {
		return "查询执行超时，请尝试缩小查询范围"
	}
	return fmt.Sprintf("查询执行失败：%s", msg)
}

func buildQASystemPrompt(schema string) string {
	return `你是一个代码知识图谱问答助手。用户会用自然语言提问关于代码结构的问题。

你的任务：
1. 根据用户的问题，生成一条 Cypher 查询语句来从 Neo4j 图数据库中检索数据
2. 用自然语言回答用户的问题

## 图谱 Schema

` + schema + `

## Cypher 生成规则

- 所有查询必须包含 WHERE ... project_id = $projectId（$projectId 会自动注入，不需要你指定值）
- 只能使用 MATCH、RETURN、WHERE、WITH、ORDER BY、SKIP、LIMIT、OPTIONAL MATCH、UNWIND、UNION
- 禁止使用 CREATE、DELETE、SET、MERGE、REMOVE、DROP 等写操作
- 必须包含 LIMIT 子句，建议不超过 50
- 节点标签可用：Package、Function、Method、Struct、Interface（都同时有 Entity 标签）
- 关系类型可用：CALLS、CONTAINS、DEFINES、IMPLEMENTS、IMPORTS
- 可以用 n.kind 属性区分实体类型：Package、Function、Method、Struct、Interface、Field

## 输出格式

先输出 Cypher 查询（放在 ` + "```cypher" + ` 代码块中），然后用中文回答问题。

## 示例

### 示例 1：查询包内的结构体

用户问：cmd/compile 包包含哪些 Struct？

` + "```cypher" + `
MATCH (p:Package)-[:CONTAINS]->(s:Struct)
WHERE p.project_id = $projectId AND p.qualified_name CONTAINS 'cmd/compile'
RETURN s.name AS name, s.qualified_name AS qualified_name
ORDER BY s.name
LIMIT 50
` + "```" + `

cmd/compile 包包含以下 Struct：（查询结果将显示在下方表格中）

### 示例 2：查询函数的调用者

用户问：谁调用了 HandleRequest 函数？

` + "```cypher" + `
MATCH (caller)-[:CALLS]->(f:Function)
WHERE f.project_id = $projectId AND f.name = 'HandleRequest'
RETURN caller.name AS caller_name, caller.kind AS caller_type, caller.file AS file
ORDER BY caller.name
LIMIT 50
` + "```" + `

以下是调用了 HandleRequest 函数的代码实体：

### 示例 3：按名字搜索实体

用户问：项目里有哪些和 auth 相关的函数？

` + "```cypher" + `
MATCH (f:Entity)
WHERE f.project_id = $projectId AND f.kind = 'Function' AND (f.name CONTAINS 'Auth' OR f.name CONTAINS 'auth')
RETURN f.name AS name, f.file AS file, f.signature AS signature
ORDER BY f.name
LIMIT 50
` + "```" + `

以下是项目中与认证相关的函数：
`
}

// GetFunctionCFG retrieves the control flow graph for a specific function from Neo4j.
func (s *Service) GetFunctionCFG(ctx context.Context, projectID, userID uuid.UUID, functionID string) (*CFGResponse, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}

	// CFG query routed through the parameterized CFGReader seam: function_id is a
	// BOUND parameter, not interpolated into Cypher. Production Adapter wiring
	// lives in pkg/graph/readmodel.
	data, err := s.functionCFG(ctx, projectID.String(), functionID)
	if err != nil {
		return nil, err
	}
	if len(data.Blocks) == 0 {
		return nil, fmt.Errorf("no CFG data found for function %s", functionID)
	}

	blocks := make([]CFGBlock, 0, len(data.Blocks))
	complexity := 0
	for _, b := range data.Blocks {
		if b.Complexity != 0 {
			complexity = b.Complexity
		}
		idx := 0
		if _, err := fmt.Sscanf(b.Name, "BB%d", &idx); err != nil {
			idx = 0
		}
		blocks = append(blocks, CFGBlock{
			ID:      b.ID,
			Index:   idx,
			Comment: b.Comment,
			IsEntry: b.IsEntry,
			IsExit:  b.IsExit,
		})
	}

	edges := make([]CFGEdge, 0, len(data.Edges))
	for _, e := range data.Edges {
		branchType := "next"
		switch e.RelType {
		case "CFG_TRUE":
			branchType = "true"
		case "CFG_FALSE":
			branchType = "false"
		}
		edges = append(edges, CFGEdge{
			Source:     e.Source,
			Target:     e.Target,
			BranchType: branchType,
		})
	}

	return &CFGResponse{
		FunctionID:   functionID,
		FunctionName: functionID,
		Blocks:       blocks,
		Edges:        edges,
		Complexity:   complexity,
	}, nil
}
