// Package api provides the HTTP router and handlers for the Core API.
package api

import (
	"context"
	"log/slog"
	"net/http"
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
	"github.com/quboliu/code-scalpel/backend/pkg/api/profile"
	"github.com/quboliu/code-scalpel/backend/pkg/api/project"
	scriptassetapi "github.com/quboliu/code-scalpel/backend/pkg/api/scriptasset"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
	studioapi "github.com/quboliu/code-scalpel/backend/pkg/api/studio"
	"github.com/quboliu/code-scalpel/backend/pkg/api/upload"
	"github.com/quboliu/code-scalpel/backend/pkg/api/workspace"
	artifactcore "github.com/quboliu/code-scalpel/backend/pkg/artifact"
	"github.com/quboliu/code-scalpel/backend/pkg/cache"
	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
	"github.com/quboliu/code-scalpel/backend/pkg/dlp"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	neo4jClient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/readmodel"
	"github.com/quboliu/code-scalpel/backend/pkg/hooks"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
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
	cacheClient         *cache.Client
	runtimeConfig       *runtimeconfig.Store
	graphSvc            *graph.Service
	generationProcessor *generationruntime.Processor
	diagramRunner       *diagramsets.Runner
	thumbnailRunner     *diagramsets.ThumbnailRunner
	agentEngine         *agent.Engine
	routineService      *routine.Service
	routineScheduler    *routine.Scheduler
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
	engine.Use(gin.Recovery())
	engine.Use(middleware.Logger())
	engine.Use(middleware.Tracing())
	engine.Use(middleware.Metrics()) // Prometheus metrics
	corsConfig := middleware.DefaultCORSConfig()
	corsConfig.AllowOrigins = r.cfg.Server.CORSAllowedOrigins
	engine.Use(middleware.CORS(corsConfig))

	// Set build info metric
	metrics.SetBuildInfo("1.0.0", "api-server")

	// Health check endpoints
	engine.GET("/health", r.healthCheck)
	engine.GET("/ready", r.readinessCheck)

	// Prometheus metrics endpoint
	engine.GET("/metrics", gin.WrapH(promhttp.Handler()))

	// API v1 routes
	v1 := engine.Group("/api/v1")
	r.registerV1Routes(v1)

	return engine
}

// registerV1Routes registers all v1 API routes.
func (r *Router) registerV1Routes(rg *gin.RouterGroup) {
	// Auth middleware
	authMiddleware := middleware.Auth(r.cfg.JWT)
	optionalAuthMiddleware := middleware.OptionalAuth(r.cfg.JWT)
	rateLimitStore := r.rateLimitStore()
	publicAuthRateLimit := middleware.NewRateLimiter(rateLimitStore, "auth_public", 0.5, 5, middleware.RateLimitByIP).Middleware()
	overviewRateLimit := middleware.NewRateLimiter(rateLimitStore, "observability_overview", 0.2, 6, middleware.RateLimitByUserOrIP).Middleware()
	publicCodyRateLimit := middleware.NewRateLimiter(rateLimitStore, "cody_public", 0.2, 3, middleware.RateLimitByIP).Middleware()
	// 裸 Cypher 逃生舱按用户限流：交互式 Console 足够（1 rps / burst 3），脚本滥用被挡。
	graphQueryRateLimit := middleware.NewRateLimiter(rateLimitStore, "graph_query", 1, 3, middleware.RateLimitByUserOrIP).Middleware()

	// Create services
	authService := auth.NewService(r.db, r.cfg.JWT)
	projectService := project.NewService(r.db, project.NewGitHubSourceImporter(r.s3Client))
	jobService := job.NewService(r.db, job.NewS3SourceArchiveFingerprinter(r.s3Client))
	observabilityService := observability.NewService(r.db, r.cfg.Observability, r.neo4jClient, r.s3Client)
	// 布局重建已改为「server 入队 layout_rebuild job → worker 执行」（方案二）。
	// API server 跑 distroless 镜像、起不了 ELK 的 node 子进程，故此处不再注入
	// 进程内 precomputer；布局计算统一由持有 layoutPrecomputer 的 worker 完成。
	graphReadModel := readmodel.NewNeo4j(r.neo4jClient)
	runtimeSnapshot, err := r.runtimeConfig.Effective(context.Background())
	if err != nil {
		slog.Warn("failed to load runtime AI config; falling back to environment", "error", err)
		runtimeSnapshot = runtimeconfig.EnvSnapshot(r.cfg)
	}
	llmProvider := runtimeconfig.NewDynamicCompletionProvider(r.runtimeConfig)
	embeddingProvider := runtimeconfig.NewDynamicEmbeddingProvider(r.runtimeConfig)

	graphService := graph.NewService(r.db, r.cfg.Graph).WithReadModel(graphReadModel)
	if llmProvider.Available() {
		graphService.WithLLM(llmProvider, runtimeSnapshot.Generation.Model)
	}
	r.graphSvc = graphService
	filesService := files.NewService(r.db, r.s3Client)

	// Wire up RAG pipeline if embedding credentials are configured
	if embeddingProvider.Available() && llmProvider.Available() {
		ragPipeline := rag.NewPipeline(
			graphReadModel.SearchReader(),
			graphReadModel.GraphSchemaReader(),
			graphReadModel.ParentEntityReader(),
			embeddingProvider,
			llmProvider,
			runtimeSnapshot.Generation.Model,
			filesService,
		)
		graphService.SetRAGPipeline(ragPipeline)
	}
	uploadService := upload.NewService(r.db, r.s3Client, r.cfg.MinIO, filesService)

	// Draw V3: Diagram Sets domain — wire indexer queue (always on) and embedder
	// (only when credentials configured). The runner is started later from
	// StartBackgroundTasks so its lifetime tracks the API server's ctx.
	diagramQueue := diagramsets.NewQueue(r.db)
	var diagramEmbedder diagramsets.EmbedProvider
	diagramEmbModel := runtimeSnapshot.Embedding.Model
	if diagramEmbModel == "" {
		diagramEmbModel = "BAAI/bge-m3"
	}
	if embeddingProvider.Available() {
		diagramEmbedder = embeddingProvider
	}
	diagramSetService := diagramset.NewService(r.db).WithIndexer(diagramQueue)
	if diagramEmbedder != nil {
		diagramSetService = diagramSetService.WithEmbedder(diagramEmbedder, diagramEmbModel)
	}
	diagramIndexer := diagramsets.NewIndexer(r.db, diagramEmbedder, diagramEmbModel)
	r.diagramRunner = diagramsets.NewRunner(diagramsets.RunnerConfig{
		Queue:   diagramQueue,
		Indexer: diagramIndexer,
	})
	memoryStore := memorycore.NewStore(r.db, embeddingProvider)

	// Draw V3: diagram thumbnail pre-render pipeline (task 202605210841).
	// The reconciler renders /diagram-sets card previews server-side so the
	// frontend serves cacheable <img> instead of re-rendering every visit.
	// Requires object storage; without it the feature stays dormant and
	// cards keep client-side rendering.
	if r.s3Client != nil {
		diagramSetService = diagramSetService.WithThumbnailStore(diagramset.NewS3ThumbnailObjectStore(r.s3Client))
		thumbnailRenderer := diagramsets.NewThumbnailRenderer(diagramsets.ThumbnailRendererConfig{})
		r.thumbnailRunner = diagramsets.NewThumbnailRunner(diagramsets.ThumbnailRunnerConfig{
			DB:       r.db,
			Renderer: thumbnailRenderer,
			Store:    r.s3Client,
		})
	}

	docCollectionService := doccollectionapi.NewService(r.db)
	docCreationService := doccreationapi.NewService(r.db)
	// task 202606012100-phase-c-aggregation: 图范式 Slice 2
	diagramParadigmService := diagramparadigmapi.NewService(r.db)
	labelService := labelapi.NewService(r.db)
	studioService := studioapi.NewService(
		studioapi.NewDiagramSetAssetLister(diagramSetService),
		studioapi.NewDocumentAssetLister(docCollectionService),
		studioapi.NewLabelAssetIndex(labelService),
	)
	// Studio workspace tree (ADR-0005)：per-user 文件夹树，draft 创建复用
	// doccollection / diagramset 服务（不重复建表/建文档 SQL）。
	studioNodeService := studioapi.NewNodeService(
		r.db,
		studioapi.NewDocumentDrafter(docCollectionService),
		studioapi.NewDiagramDrafter(diagramSetService),
	)
	// Wire DeepSeek (or whichever default provider is configured) into the
	// document extraction agents so structure / format / reasoning workflows
	// produce real LLM output instead of placeholder stubs.
	if llmProvider.Available() {
		docExtractionModel := runtimeSnapshot.Generation.Model
		docCollectionService.WithLLM(llmProvider, docExtractionModel)
		docCreationService.WithLLM(doccreationapi.NewDocumentCompletionProvider(llmProvider), docExtractionModel)
		docCreationService.WithDLPScanner(doccreationapi.NewDocumentDLPScanner(dlp.NewService(dlp.WithSemanticReviewer(dlp.NewLLMReviewer(agentLLMAdapter{inner: llmProvider}, docExtractionModel)))))
		diagramParadigmService.WithLLM(llmProvider, docExtractionModel)
	}
	generationService := generation.NewService(r.db, r.cfg.Generation).WithRuntimeConfig(r.runtimeConfig)
	profileService := profile.NewService(r.db)
	codeAnnotationService := codeannotationapi.NewService(r.db)
	artifactOrchestrator := artifactcore.NewOrchestrator(r.db, queue.New(r.db))
	artifactService := artifactapi.NewService(r.db, artifactapi.NewGenerationRevisionRunCreator(generationService), artifactapi.NewS3ArtifactObjectReader(r.s3Client)).
		WithOrchestrator(artifactOrchestrator).
		WithGraphLayoutStatusProvider(graphService)
	scriptService := scripts.NewService(r.db)
	hookService := hooks.NewService(r.db)
	// task 202605240923-m1-T3: pass s3 so CAS blob routing can route large
	// payloads to MinIO instead of cramming them into project_space_revisions.
	// task 202605241104-FU1: pass cache for tree/content read-through.
	spaceService := spaceapi.NewService(r.db, r.s3Client, r.cacheClient).WithDocPromoter(docCollectionService)
	// task 202606051346: 反向注入，启用「Document 保存 → 回写 codeset 原文件」双向绑定。
	docCollectionService.WithSpaceWriteBacker(spaceService)
	docCreationService.WithSpacePublisher(doccreationapi.NewSpaceGeneratedMarkdownPublisher(spaceService))
	docCreationService.WithDiagramAssetPublisher(doccreationapi.NewDiagramSetAssetPublisher(diagramSetService))
	// task 202605241047-m2-collab: optional Yjs collab via Hocuspocus
	// sidecar. NewCollabService tolerates an unconfigured cfg.Collab —
	// endpoints respond 503 in that case so dev environments without the
	// sidecar stay functional.
	spaceCollabService := spaceapi.NewCollabService(r.db, r.cfg.Collab)
	r.generationProcessor = generationruntime.NewProcessorWithRuntime(r.db, r.cfg.Generation, llmProvider, r.runtimeConfig, r.s3Client)

	// Create handlers
	authHandler := auth.NewHandler(authService)
	projectHandler := project.NewHandler(projectService)
	jobHandler := job.NewHandler(jobService)
	observabilityHandler := observability.NewHandler(observabilityService)
	uploadHandler := upload.NewHandler(uploadService)
	graphHandler := graph.NewHandler(graphService)
	filesHandler := files.NewHandler(filesService)
	diagramSetHandler := diagramset.NewHandler(diagramSetService)
	diagramParadigmHandler := diagramparadigmapi.NewHandler(diagramParadigmService)
	docCollectionHandler := doccollectionapi.NewHandler(docCollectionService)
	docCreationHandler := doccreationapi.NewHandler(docCreationService)
	// Studio AI-edit (ADR-0005/0006): single-shot annotation-driven edit against
	// the runtime LLM (same resolution doc-creation uses) + vision capability
	// reporting. EditService is always wired so /studio/capabilities can report
	// vision=false when no model is configured; /studio/edit returns 503 then.
	studioEditService := studioapi.NewEditService(llmProvider, r.runtimeConfig)
	studioHandler := studioapi.NewHandler(studioService).WithEditService(studioEditService)
	studioNodeHandler := studioapi.NewNodeHandler(studioNodeService)
	labelHandler := labelapi.NewHandler(labelService)
	generationHandler := generation.NewHandler(generationService)
	profileHandler := profile.NewHandler(profileService)
	codeAnnotationHandler := codeannotationapi.NewHandler(codeAnnotationService)
	artifactHandler := artifactapi.NewHandler(artifactService)
	scriptHandler := scriptassetapi.NewHandler(scriptService)
	hookHandler := hookapi.NewHandler(hookService)
	spaceHandler := spaceapi.NewHandler(spaceService).WithCollab(spaceCollabService)

	// Register routes
	authHandler.RegisterRoutes(rg, authMiddleware, publicAuthRateLimit)
	projectHandler.RegisterRoutes(rg, authMiddleware)
	jobHandler.RegisterRoutes(rg, authMiddleware)
	jobHandler.RegisterProjectRoutes(rg, authMiddleware)
	observabilityHandler.RegisterRoutes(rg, authMiddleware, overviewRateLimit)
	uploadHandler.RegisterRoutes(rg, authMiddleware)
	graphHandler.WithQueryRateLimit(graphQueryRateLimit).RegisterRoutes(rg, authMiddleware)
	filesHandler.RegisterRoutes(rg, authMiddleware)
	diagramSetHandler.RegisterRoutes(rg, authMiddleware, optionalAuthMiddleware)
	// task 202606012100-phase-c-aggregation: 图范式 Slice 2 路由
	// TODO(diagram-paradigm S2b/S3): 绑定/消费端点在后续切片补充
	diagramParadigmHandler.RegisterRoutes(rg, authMiddleware)
	studioHandler.RegisterRoutes(rg, authMiddleware)
	studioNodeHandler.RegisterRoutes(rg, authMiddleware)
	// Market（社区）：聚合全体用户已发布的 public 资产（codeset/diagram/doc/skill）。
	// TODO(market): fork/reference + paradigm 类型 待 Phase A 合并后补
	marketService := marketapi.NewService(r.db)
	marketHandler := marketapi.NewHandler(marketService)
	marketHandler.RegisterRoutes(rg, authMiddleware)
	labelHandler.RegisterRoutes(rg, authMiddleware)

	// Draw V3 chat endpoint. Single-POST SSE; the unified Agent Harness loop is the
	// sole execution path (ADR 0016 Step 5, bespoke provider.Complete path retired).
	// The engine is wired below via WithAgentEngine.
	drawChatService := drawchat.NewService(diagramSetService).
		WithDB(r.db). // 挂 DB 以便从 skills 表按引擎加载引擎 skill（ADR 0014 §三）
		WithRuntimeConfig(r.runtimeConfig).
		WithParadigmService(diagramParadigmService) // ADR 0014 §三：图范式消费（Slice 3）
	drawChatHandler := drawchat.NewHandler(drawChatService)
	drawChatHandler.RegisterRoutes(rg, authMiddleware)
	docCollectionHandler.RegisterRoutes(rg, authMiddleware)
	docCreationHandler.RegisterRoutes(rg, authMiddleware)
	generationHandler.RegisterRoutes(rg, authMiddleware)
	profileHandler.RegisterRoutes(rg, authMiddleware)
	codeAnnotationHandler.RegisterRoutes(rg, authMiddleware)
	artifactHandler.RegisterRoutes(rg, authMiddleware)
	scriptHandler.RegisterRoutes(rg, authMiddleware)
	hookHandler.RegisterRoutes(rg, authMiddleware)
	spaceHandler.RegisterRoutes(rg, authMiddleware)

	// Workspace (codeset-template bindings)
	workspaceService := workspace.NewService(r.db)
	workspaceHandler := workspace.NewHandler(workspaceService)
	workspaceHandler.RegisterRoutes(rg, authMiddleware)

	r.registerAgentRuntime(rg, agentRuntimeDeps{
		authMiddleware:      authMiddleware,
		publicCodyRateLimit: publicCodyRateLimit,
		filesService:        filesService,
		diagramSetService:   diagramSetService,
		drawChatService:     drawChatService,
		docCreationService:  docCreationService,
		graphService:        graphService,
		graphReadModel:      graphReadModel,
		graphSearch:         graphReadModel.SearchReader(),
		memoryStore:         memoryStore,
	})

	r.registerRenderProxyRoutes(rg, authMiddleware)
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
