// Package api provides the HTTP router and handlers for the Core API.
package api

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	artifactapi "github.com/quboliu/code-scalpel/backend/pkg/api/artifact"
	"github.com/quboliu/code-scalpel/backend/pkg/api/auth"
	codeannotationapi "github.com/quboliu/code-scalpel/backend/pkg/api/codeannotation"
	diagramparadigmapi "github.com/quboliu/code-scalpel/backend/pkg/api/diagramparadigm"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	doccollectionapi "github.com/quboliu/code-scalpel/backend/pkg/api/doccollection"
	doccreationapi "github.com/quboliu/code-scalpel/backend/pkg/api/doccreation"
	"github.com/quboliu/code-scalpel/backend/pkg/api/drawchat"
	"github.com/quboliu/code-scalpel/backend/pkg/api/files"
	"github.com/quboliu/code-scalpel/backend/pkg/api/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/api/graph"
	hookapi "github.com/quboliu/code-scalpel/backend/pkg/api/hookapi"
	"github.com/quboliu/code-scalpel/backend/pkg/api/job"
	labelapi "github.com/quboliu/code-scalpel/backend/pkg/api/label"
	marketapi "github.com/quboliu/code-scalpel/backend/pkg/api/market"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/api/observability"
	paradigmapi "github.com/quboliu/code-scalpel/backend/pkg/api/paradigm"
	"github.com/quboliu/code-scalpel/backend/pkg/api/profile"
	"github.com/quboliu/code-scalpel/backend/pkg/api/project"
	scriptassetapi "github.com/quboliu/code-scalpel/backend/pkg/api/scriptasset"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
	studioapi "github.com/quboliu/code-scalpel/backend/pkg/api/studio"
	"github.com/quboliu/code-scalpel/backend/pkg/api/upload"
	"github.com/quboliu/code-scalpel/backend/pkg/api/workspace"
	artifactcore "github.com/quboliu/code-scalpel/backend/pkg/artifact"
	"github.com/quboliu/code-scalpel/backend/pkg/cache"
	"github.com/quboliu/code-scalpel/backend/pkg/codesetreverse"
	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
	"github.com/quboliu/code-scalpel/backend/pkg/dlp"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/maptile"
	neo4jClient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/readmodel"
	"github.com/quboliu/code-scalpel/backend/pkg/hooks"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmextraction"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
	"github.com/quboliu/code-scalpel/backend/pkg/ratelimit"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
	"github.com/quboliu/code-scalpel/backend/pkg/scripts"
	s3Client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// Router holds all the dependencies for the API router.
type Router struct {
	db          *gorm.DB
	cfg         *config.Config
	neo4jClient *neo4jClient.Client
	s3Client    *s3Client.Client
	// task 202605241104-space-storage-followups (FU1): Redis cache wired
	// through to the Space service so GetTree / GetContent hit Redis first.
	// Nil-tolerant — NoopClient bridges dev environments without redis.
	cacheClient                  *cache.Client
	runtimeConfig                *runtimeconfig.Store
	graphSvc                     *graph.Service
	generationProcessor          *generationruntime.Processor
	diagramRunner                *diagramsets.Runner
	thumbnailRunner              *diagramsets.ThumbnailRunner
	paradigmExtractionDispatcher *paradigmextraction.Dispatcher
	agentEngine                  *agent.Engine
	routineService               *routine.Service
	routineScheduler             *routine.Scheduler
}

// NewRouter creates a new Router with all dependencies.
func NewRouter(db *gorm.DB, cfg *config.Config, neo4j *neo4jClient.Client, s3 *s3Client.Client, cacheClient *cache.Client) *Router {
	return &Router{
		db:            db,
		cfg:           cfg,
		neo4jClient:   neo4j,
		s3Client:      s3,
		cacheClient:   cacheClient,
		runtimeConfig: runtimeconfig.NewStore(db, cfg),
	}
}

// Setup creates and configures the Gin engine with all routes.
func (r *Router) Setup() *gin.Engine {
	// Set Gin mode based on environment
	if r.cfg.Server.Environment == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	engine := gin.New()

	// Global middleware
	engine.Use(middleware.RequestID())
	engine.Use(middleware.ErrorEnvelope())
	engine.Use(gin.Recovery())
	engine.Use(middleware.Logger())
	engine.Use(middleware.Tracing())
	engine.Use(middleware.Metrics()) // Prometheus metrics
	corsConfig := middleware.DefaultCORSConfig()
	corsConfig.AllowOrigins = r.cfg.Server.CORSAllowedOrigins
	engine.Use(middleware.CORS(corsConfig))

	// Set build info metric
	metrics.SetBuildInfo("1.0.0", "api-server")

	// —— error-envelope 状态污染修复（task 202607120521 / 评审 R8，已亲验）。
	//
	// 症状：打任意未注册路由 → **HTTP 200** + Content-Type: text/plain + "404 page not found"。
	// 客户端无法据状态码判定成败，错误契约的正确性被破坏。
	//
	// 根因：Gin 的 serveError（NoRoute / NoMethod 的默认处理）走的是「先 Write、后隐式
	// 200」的路径；而 ErrorEnvelope 包装器的 WriteHeader 对 < 400 的状态直接透传，于是
	// 那次 Write 补上了 200，envelope 根本没机会捕获。
	//
	// 显式注册处理器即绕开 serveError：状态码由我们自己写，envelope 正常生效。
	engine.NoRoute(func(c *gin.Context) {
		c.JSON(http.StatusNotFound, gin.H{"error": "route not found"})
	})
	// HandleMethodNotAllowed 默认是 **false**——不打开的话，方法不匹配会走 NoRoute 返回
	// 404，注册的 NoMethod 处理器**永远不会被调用**。
	// 我在真实 endpoint 上验收时就是这么发现的：修完 NoMethod 之后 DELETE 一条只支持
	// POST 的路由，拿到的仍是 404 而不是 405。光注册处理器是假修。
	engine.HandleMethodNotAllowed = true
	engine.NoMethod(func(c *gin.Context) {
		c.JSON(http.StatusMethodNotAllowed, gin.H{"error": "method not allowed"})
	})

	// Health check endpoints
	engine.GET("/health", r.healthCheck)
	engine.GET("/ready", r.readinessCheck)

	// Prometheus metrics endpoint
	engine.GET("/metrics", gin.WrapH(promhttp.Handler()))

	// API v1 routes
	v1 := engine.Group("/api/v1")

	// LLM 成本闸门（task 202607120521 / 评审 R6）。
	//
	// 挂在 v1 组上、按 middleware.LLMCostRoutes 声明表命中才限流。这样「所有 LLM 端点
	// 都被限流」是一个 choke point 保证的，而不是靠 6 个 handler 各自记得挂——第 7 个
	// LLM 端点上线时，登记到那张表里就自动被覆盖。
	//
	// 额度：0.2 rps + burst 3 —— 交互式使用（想一想再问一句）绰绰有余，脚本化刷 LLM
	// 会被挡在门外。
	v1.Use(middleware.LLMRateLimit(r.llmRateLimit()))

	r.registerV1Routes(v1)

	return engine
}

// llmRateLimit 构造 LLM 端点的按用户限流器。
func (r *Router) llmRateLimit() gin.HandlerFunc {
	return middleware.NewRateLimiter(
		r.rateLimitStore(), "llm_generation", 0.2, 3, middleware.RateLimitByUserOrIP,
	).Middleware()
}

// registerV1Routes registers all v1 API routes.
func (r *Router) registerV1Routes(rg *gin.RouterGroup) {
	infra := r.buildInfra()
	svc := r.buildServices(infra)
	r.wireBackReferences(svc)
	r.registerCodesetRoutes(rg, infra, svc)
	r.registerAuthoringRoutes(rg, infra, svc)
	r.registerAssetRoutes(rg, infra, svc)
	r.registerSpaceRoutes(rg, infra, svc)

	r.registerAgentRuntime(rg, agentRuntimeDeps{
		authMiddleware:      infra.authMiddleware,
		publicCodyRateLimit: infra.publicCodyRateLimit,
		filesService:        svc.filesService,
		diagramSetService:   svc.diagramSetService,
		drawChatService:     svc.drawChatService,
		docCreationService:  svc.docCreationService,
		graphService:        svc.graphService,
		graphReadModel:      infra.graphReadModel,
		graphSearch:         infra.graphReadModel.SearchReader(),
		memoryStore:         svc.memoryStore,
	})

	r.registerRenderProxyRoutes(rg, infra.authMiddleware)
}

type apiInfra struct {
	authMiddleware         gin.HandlerFunc
	optionalAuthMiddleware gin.HandlerFunc
	publicAuthRateLimit    gin.HandlerFunc
	overviewRateLimit      gin.HandlerFunc
	publicCodyRateLimit    gin.HandlerFunc
	graphQueryRateLimit    gin.HandlerFunc
	graphReadModel         *readmodel.Model
	runtimeSnapshot        runtimeconfig.Snapshot
	llmProvider            *runtimeconfig.DynamicCompletionProvider
	embeddingProvider      *runtimeconfig.DynamicEmbeddingProvider
}

type apiServices struct {
	authService            *auth.Service
	projectService         *project.Service
	jobService             *job.Service
	observabilityService   *observability.Service
	graphService           *graph.Service
	filesService           *files.Service
	uploadService          *upload.Service
	diagramSetService      *diagramset.Service
	memoryStore            *memorycore.Store
	docCollectionService   *doccollectionapi.Service
	docCreationService     *doccreationapi.Service
	diagramParadigmService *diagramparadigmapi.Service
	paradigmService        *paradigmapi.Service
	labelService           *labelapi.Service
	studioService          *studioapi.Service
	studioNodeService      *studioapi.NodeService
	studioEditService      *studioapi.EditService
	generationService      *generation.Service
	profileService         *profile.Service
	codeAnnotationService  *codeannotationapi.Service
	artifactService        *artifactapi.Service
	scriptService          *scripts.Service
	hookService            *hooks.Service
	spaceService           *spaceapi.Service
	spaceCollabService     *spaceapi.CollabService
	workspaceService       *workspace.Service
	marketService          *marketapi.Service
	drawChatService        *drawchat.Service
}

func (r *Router) buildInfra() apiInfra {
	// Auth middleware
	authRepo := auth.NewGormRepository(r.db)
	sessionValidator := auth.NewSessionValidator(authRepo)

	// jwtSessionValidator 让 **JWT 路径也过 session 撤销校验**（task 202607120521 / R4）。
	//
	// 在此之前：撤销只写 user_sessions.revoked_at，而 JWT 是完全无状态的——撤销全部
	// 会话后旧 JWT 仍能通行 24 小时（已亲验）。「可撤销会话」对 JWT 客户端形同虚设。
	//
	// 注入它之后，撤销权威唯一化到 user_sessions 表，两条凭证路径都认这一个权威。
	//
	// **回滚闸门**：这是 P 级变更。若上线后出现预期外的大面积 401，把这个参数换回
	// nil 即退回旧行为（JWT 不过撤销校验），无需回滚代码、无需重新构建镜像逻辑。
	jwtSessionValidator := auth.NewJWTSessionValidator(authRepo)

	authMiddleware := middleware.AuthWithSessionAndRevocation(r.cfg.JWT, sessionValidator, jwtSessionValidator)
	optionalAuthMiddleware := middleware.OptionalAuthWithSession(r.cfg.JWT, sessionValidator)
	rateLimitStore := r.rateLimitStore()
	publicAuthRateLimit := middleware.NewRateLimiter(rateLimitStore, "auth_public", 0.5, 5, middleware.RateLimitByIP).Middleware()
	overviewRateLimit := middleware.NewRateLimiter(rateLimitStore, "observability_overview", 0.2, 6, middleware.RateLimitByUserOrIP).Middleware()
	publicCodyRateLimit := middleware.NewRateLimiter(rateLimitStore, "cody_public", 0.2, 3, middleware.RateLimitByIP).Middleware()
	// 裸 Cypher 逃生舱按用户限流：交互式 Console 足够（1 rps / burst 3），脚本滥用被挡。
	graphQueryRateLimit := middleware.NewRateLimiter(rateLimitStore, "graph_query", 1, 3, middleware.RateLimitByUserOrIP).Middleware()

	graphReadModel := readmodel.NewNeo4j(r.neo4jClient)
	runtimeSnapshot, err := r.runtimeConfig.Effective(context.Background())
	if err != nil {
		slog.Warn("failed to load runtime AI config; falling back to environment", "error", err)
		runtimeSnapshot = runtimeconfig.EnvSnapshot(r.cfg)
	}
	llmProvider := runtimeconfig.NewDynamicCompletionProvider(r.runtimeConfig)
	embeddingProvider := runtimeconfig.NewDynamicEmbeddingProvider(r.runtimeConfig)

	return apiInfra{
		authMiddleware:         authMiddleware,
		optionalAuthMiddleware: optionalAuthMiddleware,
		publicAuthRateLimit:    publicAuthRateLimit,
		overviewRateLimit:      overviewRateLimit,
		publicCodyRateLimit:    publicCodyRateLimit,
		graphQueryRateLimit:    graphQueryRateLimit,
		graphReadModel:         graphReadModel,
		runtimeSnapshot:        runtimeSnapshot,
		llmProvider:            llmProvider,
		embeddingProvider:      embeddingProvider,
	}
}

func (r *Router) buildServices(infra apiInfra) *apiServices {
	svc := &apiServices{}
	r.buildCoreServices(svc)
	r.buildGraphFilesServices(infra, svc)
	r.buildDiagramServices(infra, svc)
	r.buildDocStudioServices(infra, svc)
	r.buildAssetServices(svc)
	r.buildSpaceServices(infra, svc)
	r.buildPlatformServices(svc)
	return svc
}

func (r *Router) buildCoreServices(svc *apiServices) {
	// Create services
	svc.authService = auth.NewService(auth.NewGormRepository(r.db), r.cfg.JWT)
	svc.projectService = project.NewService(project.NewGormRepository(r.db), project.NewGitHubSourceImporter(r.s3Client))
	svc.jobService = job.NewService(job.NewGormRepository(r.db), job.NewS3SourceArchiveFingerprinter(r.s3Client))
	svc.observabilityService = observability.NewService(observability.NewGormRepository(r.db), r.cfg.Observability, r.neo4jClient, r.s3Client)
	// 布局重建已改为「server 入队 layout_rebuild job → worker 执行」（方案二）。
	// API server 跑 distroless 镜像、起不了 ELK 的 node 子进程，故此处不再注入
	// 进程内 precomputer；布局计算统一由持有 layoutPrecomputer 的 worker 完成。
}

func (r *Router) buildGraphFilesServices(infra apiInfra, svc *apiServices) {
	graphService := graph.NewService(graph.NewGormRepository(r.db), r.cfg.Graph).
		WithReadModel(infra.graphReadModel).
		WithMapTileStore(maptile.NewStore(r.db))
	if infra.llmProvider.Available() {
		graphService.WithLLM(infra.llmProvider, infra.runtimeSnapshot.Generation.Model)
	}
	r.graphSvc = graphService
	svc.graphService = graphService
	filesService := files.NewService(files.NewGormRepository(r.db), r.s3Client)
	svc.filesService = filesService

	// Wire up RAG pipeline if embedding credentials are configured
	if infra.embeddingProvider.Available() && infra.llmProvider.Available() {
		ragPipeline := rag.NewPipeline(
			infra.graphReadModel.SearchReader(),
			infra.graphReadModel.GraphSchemaReader(),
			infra.graphReadModel.ParentEntityReader(),
			infra.embeddingProvider,
			infra.llmProvider,
			infra.runtimeSnapshot.Generation.Model,
			filesService,
		)
		graphService.SetRAGPipeline(ragPipeline)
	}
	svc.uploadService = upload.NewService(upload.NewGormRepository(r.db), r.s3Client, r.cfg.MinIO, filesService)
}

func (r *Router) buildDiagramServices(infra apiInfra, svc *apiServices) {
	// Draw V3: Diagram Sets domain — wire indexer queue (always on) and embedder
	// (only when credentials configured). The runner is started later from
	// StartBackgroundTasks so its lifetime tracks the API server's ctx.
	diagramQueue := diagramsets.NewQueue(r.db)
	var diagramEmbedder diagramsets.EmbedProvider
	diagramEmbModel := infra.runtimeSnapshot.Embedding.Model
	if diagramEmbModel == "" {
		diagramEmbModel = "BAAI/bge-m3"
	}
	if infra.embeddingProvider.Available() {
		diagramEmbedder = infra.embeddingProvider
	}
	diagramSetService := diagramset.NewService(diagramset.NewGormRepository(r.db)).WithIndexer(diagramQueue)
	if diagramEmbedder != nil {
		diagramSetService = diagramSetService.WithEmbedder(diagramEmbedder, diagramEmbModel)
	}
	svc.diagramSetService = diagramSetService
	diagramIndexer := diagramsets.NewIndexer(r.db, diagramEmbedder, diagramEmbModel)
	r.diagramRunner = diagramsets.NewRunner(diagramsets.RunnerConfig{
		Queue:   diagramQueue,
		Indexer: diagramIndexer,
	})
	svc.memoryStore = memorycore.NewStore(r.db, infra.embeddingProvider)

	// Draw V3: diagram thumbnail pre-render pipeline (task 202605210841).
	// The reconciler renders /diagram-sets card previews server-side so the
	// frontend serves cacheable <img> instead of re-rendering every visit.
	// Requires object storage; without it the feature stays dormant and
	// cards keep client-side rendering.
	if r.s3Client != nil {
		diagramSetService = diagramSetService.WithThumbnailStore(diagramset.NewS3ThumbnailObjectStore(r.s3Client))
		svc.diagramSetService = diagramSetService
		thumbnailRenderer := diagramsets.NewThumbnailRenderer(diagramsets.ThumbnailRendererConfig{})
		r.thumbnailRunner = diagramsets.NewThumbnailRunner(diagramsets.ThumbnailRunnerConfig{
			DB:       r.db,
			Renderer: thumbnailRenderer,
			Store:    r.s3Client,
		})
	}
}

func (r *Router) buildDocStudioServices(infra apiInfra, svc *apiServices) {
	paradigmExtractionQueue := paradigmextraction.NewQueue(r.db)
	svc.diagramSetService.WithParadigmExtractionEnqueuer(paradigmExtractionQueue)

	docCollectionService := doccollectionapi.NewService(doccollectionapi.NewGormRepository(r.db)).
		WithParadigmExtractionEnqueuer(paradigmExtractionQueue)
	svc.docCollectionService = docCollectionService
	docCreationService := doccreationapi.NewService(doccreationapi.NewGormRepository(r.db)).
		WithParadigmExtractionEnqueuer(paradigmExtractionQueue).
		WithParadigmReferenceResolver(paradigmreference.NewResolver(r.db))
	docCreationService.WithComposerResolver(composerctx.NewResolver(r.db))
	svc.docCreationService = docCreationService
	// task 202606012100-phase-c-aggregation: 图范式 Slice 2
	svc.diagramParadigmService = diagramparadigmapi.NewService(diagramparadigmapi.NewGormRepository(r.db))
	// task 202607142230-paradigm-bilink-redesign: S1/S5a 统一范式双链与草稿。
	svc.paradigmService = paradigmapi.NewService(paradigmapi.NewGormRepository(r.db)).
		WithCompletionProvider(infra.llmProvider, infra.runtimeSnapshot.Generation.Model)
	paradigmExtractor := paradigmextraction.NewExtractor(r.db, infra.llmProvider, infra.runtimeSnapshot.Generation.Model)
	r.paradigmExtractionDispatcher = paradigmextraction.NewDispatcher(paradigmextraction.DispatcherConfig{
		Queue:     paradigmExtractionQueue,
		Extractor: paradigmExtractor,
		// CS_PARADIGM_BACKFILL_DISABLED=true 关闭存量守护 backfill（创建点入队不受影响），
		// dev 栈控 LLM 成本；2026-07-15 用户裁决：验证抽样即可，不全量跑存量语料。
		BackfillDisabled: os.Getenv("CS_PARADIGM_BACKFILL_DISABLED") == "true",
		// Codeset backfill is opt-in: one asset consumes eight reverse-document
		// calls plus one paradigm call. Natural analysis.completed enqueueing is
		// unaffected.
		CodesetBackfillEnabled: os.Getenv("CS_PARADIGM_CODESET_BACKFILL_DISABLED") == "false",
	})
	labelService := labelapi.NewService(labelapi.NewGormRepository(r.db))
	svc.labelService = labelService
	svc.studioService = studioapi.NewService(
		studioapi.NewDiagramSetAssetLister(svc.diagramSetService),
		studioapi.NewDocumentAssetLister(docCollectionService),
		studioapi.NewLabelAssetIndex(labelService),
	)
	// Studio workspace tree (ADR-0005)：per-user 文件夹树，draft 创建复用
	// doccollection / diagramset 服务（不重复建表/建文档 SQL）。
	svc.studioNodeService = studioapi.NewNodeService(
		studioapi.NewGormRepository(r.db),
		studioapi.NewDocumentDrafter(docCollectionService),
		studioapi.NewDiagramDrafter(svc.diagramSetService),
	)
	// Wire DeepSeek (or whichever default provider is configured) into the
	// document extraction agents so structure / format / reasoning workflows
	// produce real LLM output instead of placeholder stubs.
	if infra.llmProvider.Available() {
		docExtractionModel := infra.runtimeSnapshot.Generation.Model
		docCollectionService.WithLLM(infra.llmProvider, docExtractionModel)
		docCreationService.WithLLM(doccreationapi.NewDocumentCompletionProvider(infra.llmProvider), docExtractionModel)
		docCreationService.WithDLPScanner(doccreationapi.NewDocumentDLPScanner(dlp.NewService(dlp.WithSemanticReviewer(dlp.NewLLMReviewer(agentLLMAdapter{inner: infra.llmProvider}, docExtractionModel)))))
		svc.diagramParadigmService.WithLLM(infra.llmProvider, docExtractionModel)
	}
	// Studio AI-edit (ADR-0005/0006): single-shot annotation-driven edit against
	// the runtime LLM (same resolution doc-creation uses) + vision capability
	// reporting. EditService is always wired so /studio/capabilities can report
	// vision=false when no model is configured; /studio/edit returns 503 then.
	svc.studioEditService = studioapi.NewEditService(infra.llmProvider, r.runtimeConfig)
}

func (r *Router) buildAssetServices(svc *apiServices) {
	generationService := generation.NewService(generation.NewGormRepository(r.db), r.cfg.Generation).
		WithRuntimeConfig(r.runtimeConfig).
		WithParadigmReferenceResolver(paradigmreference.NewResolver(r.db))
	svc.generationService = generationService
	svc.profileService = profile.NewService(profile.NewGormRepository(r.db))
	svc.codeAnnotationService = codeannotationapi.NewService(codeannotationapi.NewGormRepository(r.db))
	artifactOrchestrator := artifactcore.NewOrchestrator(r.db, queue.New(r.db))
	svc.artifactService = artifactapi.NewService(artifactapi.NewGormRepository(r.db), artifactapi.NewGenerationRevisionRunCreator(generationService), artifactapi.NewS3ArtifactObjectReader(r.s3Client)).
		WithOrchestrator(artifactOrchestrator).
		WithGraphLayoutStatusProvider(svc.graphService)
	svc.scriptService = scripts.NewService(r.db)
	svc.hookService = hooks.NewService(r.db)
}

func (r *Router) buildSpaceServices(infra apiInfra, svc *apiServices) {
	// task 202605240923-m1-T3: pass s3 so CAS blob routing can route large
	// payloads to MinIO instead of cramming them into project_space_revisions.
	// task 202605241104-FU1: pass cache for tree/content read-through.
	spaceService := spaceapi.NewService(spaceapi.NewGormRepository(r.db), r.s3Client, r.cacheClient).WithDocPromoter(svc.docCollectionService)
	svc.spaceService = spaceService
	if r.paradigmExtractionDispatcher != nil {
		r.paradigmExtractionDispatcher.WithCodesetReverse(codesetreverse.New(
			codesetreverse.NewGormProjectLoader(r.db),
			codesetreverse.NewSpaceReader(spaceService),
			spaceService,
			codesetreverse.NewParadigmWriter(svc.paradigmService),
			infra.llmProvider,
			infra.runtimeSnapshot.Generation.Model,
		).WithGraphFacts(codesetreverse.NewGraphReader(svc.graphService)))
	}
	// task 202605241047-m2-collab: optional Yjs collab via Hocuspocus
	// sidecar. NewCollabService tolerates an unconfigured cfg.Collab —
	// endpoints respond 503 in that case so dev environments without the
	// sidecar stay functional.
	svc.spaceCollabService = spaceapi.NewCollabService(spaceapi.NewGormRepository(r.db), r.cfg.Collab)
	r.generationProcessor = generationruntime.NewProcessorWithRuntime(r.db, r.cfg.Generation, infra.llmProvider, r.runtimeConfig, r.s3Client)
}

func (r *Router) buildPlatformServices(svc *apiServices) {
	// Market（社区）：聚合全体用户已发布的 public 资产（codeset/diagram/doc/skill）。
	// TODO(market): fork/reference + paradigm 类型 待 Phase A 合并后补
	svc.marketService = marketapi.NewService(marketapi.NewGormRepository(r.db))

	// Draw V3 chat endpoint. Single-POST SSE; the unified Agent Harness loop is the
	// sole execution path (ADR 0016 Step 5, bespoke provider.Complete path retired).
	// The engine is wired below via WithAgentEngine.
	svc.drawChatService = drawchat.NewService(svc.diagramSetService).
		WithDB(r.db). // 挂 DB 以便从 skills 表按引擎加载引擎 skill（ADR 0014 §三）
		WithRuntimeConfig(r.runtimeConfig).
		WithParadigmService(svc.diagramParadigmService) // ADR 0014 §三：图范式消费（Slice 3）

	// Workspace (codeset-template bindings)
	svc.workspaceService = workspace.NewService(workspace.NewGormRepository(r.db))
}

func (r *Router) wireBackReferences(svc *apiServices) {
	// task 202606051346: 反向注入，启用「Document 保存 → 回写 codeset 原文件」双向绑定。
	svc.docCollectionService.WithSpaceWriteBacker(svc.spaceService)
	svc.docCreationService.WithSpacePublisher(doccreationapi.NewSpaceGeneratedMarkdownPublisher(svc.spaceService))
	svc.docCreationService.WithDiagramAssetPublisher(doccreationapi.NewDiagramSetAssetPublisher(svc.diagramSetService))
}

func (r *Router) registerCodesetRoutes(rg *gin.RouterGroup, infra apiInfra, svc *apiServices) {
	authHandler := auth.NewHandler(svc.authService)
	projectHandler := project.NewHandler(svc.projectService)
	jobHandler := job.NewHandler(svc.jobService)
	observabilityHandler := observability.NewHandler(svc.observabilityService)
	uploadHandler := upload.NewHandler(svc.uploadService)
	graphHandler := graph.NewHandler(svc.graphService)
	filesHandler := files.NewHandler(svc.filesService)
	workspaceHandler := workspace.NewHandler(svc.workspaceService)
	codeAnnotationHandler := codeannotationapi.NewHandler(svc.codeAnnotationService)

	authHandler.RegisterRoutes(rg, infra.authMiddleware, infra.publicAuthRateLimit)
	projectHandler.RegisterRoutes(rg, infra.authMiddleware)
	jobHandler.RegisterRoutes(rg, infra.authMiddleware)
	jobHandler.RegisterProjectRoutes(rg, infra.authMiddleware)
	observabilityHandler.RegisterRoutes(rg, infra.authMiddleware, infra.overviewRateLimit)
	uploadHandler.RegisterRoutes(rg, infra.authMiddleware)
	graphHandler.WithQueryRateLimit(infra.graphQueryRateLimit).RegisterRoutes(rg, infra.authMiddleware)
	filesHandler.RegisterRoutes(rg, infra.authMiddleware)
	workspaceHandler.RegisterRoutes(rg, infra.authMiddleware)
	codeAnnotationHandler.RegisterRoutes(rg, infra.authMiddleware)
}

func (r *Router) registerAuthoringRoutes(rg *gin.RouterGroup, infra apiInfra, svc *apiServices) {
	diagramSetHandler := diagramset.NewHandler(svc.diagramSetService)
	diagramParadigmHandler := diagramparadigmapi.NewHandler(svc.diagramParadigmService)
	paradigmHandler := paradigmapi.NewHandler(svc.paradigmService)
	studioHandler := studioapi.NewHandler(svc.studioService).WithEditService(svc.studioEditService)
	studioNodeHandler := studioapi.NewNodeHandler(svc.studioNodeService)
	marketHandler := marketapi.NewHandler(svc.marketService)
	labelHandler := labelapi.NewHandler(svc.labelService)
	drawChatHandler := drawchat.NewHandler(svc.drawChatService)
	// Draw 面会话读端点（list/replay/delete），复用统一会话存储；写路径仍在
	// POST /draw-agent/chat 的统一 loop 里。task 202607112308-draw-conversation-read-api。
	drawConversationsHandler := drawchat.NewConversationsHandler(agent.NewConversationStore(r.db))
	docCollectionHandler := doccollectionapi.NewHandler(svc.docCollectionService)
	docCreationHandler := doccreationapi.NewHandler(svc.docCreationService)

	diagramSetHandler.RegisterRoutes(rg, infra.authMiddleware, infra.optionalAuthMiddleware)
	// task 202606012100-phase-c-aggregation: 图范式 Slice 2 路由
	// TODO(diagram-paradigm S2b/S3): 绑定/消费端点在后续切片补充
	diagramParadigmHandler.RegisterRoutes(rg, infra.authMiddleware)
	paradigmHandler.RegisterRoutes(rg, infra.authMiddleware)
	studioHandler.RegisterRoutes(rg, infra.authMiddleware)
	studioNodeHandler.RegisterRoutes(rg, infra.authMiddleware)
	marketHandler.RegisterRoutes(rg, infra.authMiddleware)
	labelHandler.RegisterRoutes(rg, infra.authMiddleware)
	drawChatHandler.RegisterRoutes(rg, infra.authMiddleware)
	drawConversationsHandler.RegisterRoutes(rg, infra.authMiddleware)
	docCollectionHandler.RegisterRoutes(rg, infra.authMiddleware)
	docCreationHandler.RegisterRoutes(rg, infra.authMiddleware)
}

func (r *Router) registerAssetRoutes(rg *gin.RouterGroup, infra apiInfra, svc *apiServices) {
	generationHandler := generation.NewHandler(svc.generationService)
	profileHandler := profile.NewHandler(svc.profileService)
	artifactHandler := artifactapi.NewHandler(svc.artifactService)
	scriptHandler := scriptassetapi.NewHandler(svc.scriptService)
	hookHandler := hookapi.NewHandler(svc.hookService)

	generationHandler.RegisterRoutes(rg, infra.authMiddleware)
	profileHandler.RegisterRoutes(rg, infra.authMiddleware)
	artifactHandler.RegisterRoutes(rg, infra.authMiddleware)
	scriptHandler.RegisterRoutes(rg, infra.authMiddleware)
	hookHandler.RegisterRoutes(rg, infra.authMiddleware)
}

func (r *Router) registerSpaceRoutes(rg *gin.RouterGroup, infra apiInfra, svc *apiServices) {
	spaceHandler := spaceapi.NewHandler(svc.spaceService).WithCollab(svc.spaceCollabService)

	spaceHandler.RegisterRoutes(rg, infra.authMiddleware)
}

// StartBackgroundTasks starts long-running API side background tasks.
func (r *Router) StartBackgroundTasks(ctx context.Context) {
	if r.graphSvc != nil {
		r.graphSvc.StartBackgroundTasks(ctx)
		// 启动缓存失效监听：Worker 完成任务时通过 LISTEN/NOTIFY 通知 API 立即失效缓存
		r.graphSvc.SubscribeCacheInvalidation(ctx, r.cfg.Database.DSN())
	}
	if r.generationProcessor != nil && r.cfg.Generation.RunsInAPI() {
		r.generationProcessor.Start(ctx)
	}
	if r.diagramRunner != nil {
		go r.diagramRunner.Run(ctx)
	}
	if r.thumbnailRunner != nil {
		go r.thumbnailRunner.Run(ctx)
	}
	if r.paradigmExtractionDispatcher != nil {
		go r.paradigmExtractionDispatcher.Run(ctx)
	}
	// 定时例程调度循环（SKIP LOCKED 到点扫描 + 完成对账）。
	if r.routineScheduler != nil {
		go r.routineScheduler.Run(ctx)
	}
}

// healthCheck returns the health status of the server.
func (r *Router) healthCheck(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status":  "healthy",
		"service": "code-scalpel-api",
	})
}

func (r *Router) rateLimitStore() ratelimit.Store {
	memory := ratelimit.NewInProcessStore()
	backend := "auto"
	if r != nil && r.cfg != nil {
		backend = strings.ToLower(strings.TrimSpace(r.cfg.Server.RateLimitBackend))
	}

	switch backend {
	case "", "auto":
		if r != nil && r.cacheClient != nil && !r.cacheClient.IsNoop() {
			return ratelimit.NewRedisStore(r.cacheClient, memory)
		}
		return memory
	case "memory":
		return memory
	case "redis":
		if r == nil {
			return ratelimit.NewRedisStore(nil, memory)
		}
		return ratelimit.NewRedisStore(r.cacheClient, memory)
	default:
		slog.Warn("invalid RATE_LIMIT_BACKEND; falling back to memory", "backend", backend)
		return memory
	}
}

// readinessCheck returns the readiness status including database connectivity.
func (r *Router) readinessCheck(c *gin.Context) {
	// Check PostgreSQL
	sqlDB, err := r.db.DB()
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"status": "not ready",
			"error":  "database connection error",
		})
		return
	}

	if err := sqlDB.Ping(); err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"status": "not ready",
			"error":  "database ping failed",
		})
		return
	}

	// Check Neo4j
	if r.neo4jClient != nil {
		if err := r.neo4jClient.Ping(c.Request.Context()); err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{
				"status": "not ready",
				"error":  "neo4j connection error",
			})
			return
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"status":   "ready",
		"service":  "code-scalpel-api",
		"database": "connected",
		"neo4j":    "connected",
	})
}
