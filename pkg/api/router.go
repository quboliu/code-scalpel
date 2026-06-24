// Package api provides the HTTP router and handlers for the Core API.
package api

import (
	"bytes"
	"context"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	artifactapi "github.com/quboliu/code-scalpel/backend/pkg/api/artifact"
	"github.com/quboliu/code-scalpel/backend/pkg/api/auth"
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
	"github.com/quboliu/code-scalpel/backend/pkg/hooks"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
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
		db:          db,
		cfg:         cfg,
		neo4jClient: neo4j,
		s3Client:    s3,
		cacheClient: cacheClient,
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
	engine.Use(middleware.Metrics()) // Prometheus metrics
	engine.Use(middleware.CORS(middleware.DefaultCORSConfig()))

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
	publicAuthRateLimit := middleware.NewRateLimiter("auth_public", 0.5, 5, middleware.RateLimitByIP).Middleware()
	overviewRateLimit := middleware.NewRateLimiter("observability_overview", 0.2, 6, middleware.RateLimitByUserOrIP).Middleware()
	publicCodyRateLimit := middleware.NewRateLimiter("cody_public", 0.2, 3, middleware.RateLimitByIP).Middleware()

	// Create services
	authService := auth.NewService(r.db, r.cfg.JWT)
	projectService := project.NewService(r.db)
	jobService := job.NewService(r.db, r.s3Client)
	observabilityService := observability.NewService(r.db, r.cfg.Observability, r.neo4jClient, r.s3Client)
	// 布局重建已改为「server 入队 layout_rebuild job → worker 执行」（方案二）。
	// API server 跑 distroless 镜像、起不了 ELK 的 node 子进程，故此处不再注入
	// 进程内 precomputer；布局计算统一由持有 layoutPrecomputer 的 worker 完成。
	graphService := graph.NewService(r.db, r.neo4jClient, r.cfg.Graph, r.cfg.Generation)
	r.graphSvc = graphService
	filesService := files.NewService(r.db, r.s3Client)

	// Wire up RAG pipeline if embedding credentials are configured
	if r.cfg.Embedding.HasEmbeddingCredentials() {
		embProvider := generationruntime.NewOpenAIEmbeddingClient(r.cfg.Embedding)
		if embProvider != nil && embProvider.Available() {
			var llmProvider generationruntime.CompletionProvider
			if r.cfg.Generation.HasDeepSeekCredentials() {
				llmProvider = generationruntime.NewDeepSeekClient(r.cfg.Generation)
			}
			if llmProvider != nil && llmProvider.Available() {
				llmModel := r.cfg.Generation.DefaultModel
				if llmModel == "" {
					llmModel = "deepseek-chat"
				}
				ragPipeline := rag.NewPipeline(r.neo4jClient, embProvider, llmProvider, llmModel, filesService)
				graphService.SetRAGPipeline(ragPipeline)
			}
		}
	}
	uploadService := upload.NewService(r.db, r.s3Client, r.cfg.MinIO, filesService)

	// Draw V3: Diagram Sets domain — wire indexer queue (always on) and embedder
	// (only when credentials configured). The runner is started later from
	// StartBackgroundTasks so its lifetime tracks the API server's ctx.
	diagramQueue := diagramsets.NewQueue(r.db)
	var diagramEmbedder diagramsets.EmbedProvider
	diagramEmbModel := r.cfg.Embedding.Model
	if diagramEmbModel == "" {
		diagramEmbModel = "text-embedding-3-small"
	}
	if r.cfg.Embedding.HasEmbeddingCredentials() {
		if p := generationruntime.NewOpenAIEmbeddingClient(r.cfg.Embedding); p != nil && p.Available() {
			diagramEmbedder = p
		}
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
	memoryStore := memorycore.NewStore(r.db, generationruntime.NewOpenAIEmbeddingClient(r.cfg.Embedding))

	// Draw V3: diagram thumbnail pre-render pipeline (task 202605210841).
	// The reconciler renders /diagram-sets card previews server-side so the
	// frontend serves cacheable <img> instead of re-rendering every visit.
	// Requires object storage; without it the feature stays dormant and
	// cards keep client-side rendering.
	if r.s3Client != nil {
		diagramSetService = diagramSetService.WithThumbnailStore(r.s3Client)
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
	studioService := studioapi.NewService(diagramSetService, docCollectionService, labelService)
	// Wire DeepSeek (or whichever default provider is configured) into the
	// document extraction agents so structure / format / reasoning workflows
	// produce real LLM output instead of placeholder stubs.
	if r.cfg.Generation.HasDeepSeekCredentials() {
		dsClient := generationruntime.NewDeepSeekClient(r.cfg.Generation)
		if dsClient != nil && dsClient.Available() {
			docExtractionModel := r.cfg.Generation.DefaultModel
			if docExtractionModel == "" {
				docExtractionModel = "deepseek-chat"
			}
			docCollectionService.WithLLM(dsClient, docExtractionModel)
			docCreationService.WithLLM(dsClient, docExtractionModel)
			docCreationService.WithDLPService(dlp.NewService(dlp.WithSemanticReviewer(dlp.NewLLMReviewer(agentLLMAdapter{inner: dsClient}, docExtractionModel))))
			diagramParadigmService.WithLLM(dsClient, docExtractionModel)
		}
	}
	generationService := generation.NewService(r.db, r.cfg.Generation)
	profileService := profile.NewService(r.db)
	artifactOrchestrator := artifactcore.NewOrchestrator(r.db, queue.New(r.db))
	artifactService := artifactapi.NewService(r.db, generationService, r.s3Client).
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
	docCreationService.WithSpacePublisher(spaceService)
	docCreationService.WithDiagramAssetPublisher(diagramSetService)
	// task 202605241047-m2-collab: optional Yjs collab via Hocuspocus
	// sidecar. NewCollabService tolerates an unconfigured cfg.Collab —
	// endpoints respond 503 in that case so dev environments without the
	// sidecar stay functional.
	spaceCollabService := spaceapi.NewCollabService(r.db, r.cfg.Collab)
	r.generationProcessor = generationruntime.NewProcessor(r.db, r.cfg.Generation, r.s3Client)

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
	studioHandler := studioapi.NewHandler(studioService)
	labelHandler := labelapi.NewHandler(labelService)
	generationHandler := generation.NewHandler(generationService)
	profileHandler := profile.NewHandler(profileService)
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
	graphHandler.RegisterRoutes(rg, authMiddleware)
	filesHandler.RegisterRoutes(rg, authMiddleware)
	diagramSetHandler.RegisterRoutes(rg, authMiddleware, optionalAuthMiddleware)
	// task 202606012100-phase-c-aggregation: 图范式 Slice 2 路由
	// TODO(diagram-paradigm S2b/S3): 绑定/消费端点在后续切片补充
	diagramParadigmHandler.RegisterRoutes(rg, authMiddleware)
	studioHandler.RegisterRoutes(rg, authMiddleware)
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
		WithDB(r.db).                               // 挂 DB 以便从 skills 表按引擎加载引擎 skill（ADR 0014 §三）
		WithParadigmService(diagramParadigmService) // ADR 0014 §三：图范式消费（Slice 3）
	drawChatHandler := drawchat.NewHandler(drawChatService)
	drawChatHandler.RegisterRoutes(rg, authMiddleware)
	docCollectionHandler.RegisterRoutes(rg, authMiddleware)
	docCreationHandler.RegisterRoutes(rg, authMiddleware)
	generationHandler.RegisterRoutes(rg, authMiddleware)
	profileHandler.RegisterRoutes(rg, authMiddleware)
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
		memoryStore:         memoryStore,
	})

	// Diagram renderer proxies
	rg.POST("/render/plantuml", authMiddleware, r.proxyPlantUML)
	rg.POST("/render/d2", authMiddleware, r.proxyD2)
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

// proxyPlantUML proxies diagram rendering requests to the PlantUML server.
// Accepts POST with raw PlantUML text, returns SVG.
func (r *Router) proxyPlantUML(c *gin.Context) {
	body, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.String(http.StatusBadRequest, "failed to read body")
		return
	}

	encoded := plantUMLEncode(string(body))
	plantumlURL := fmt.Sprintf("http://plantuml-server:8080/svg/~h%s", encoded)

	resp, err := http.Get(plantumlURL)
	if err != nil {
		c.String(http.StatusBadGateway, "PlantUML server unreachable: %v", err)
		return
	}
	defer resp.Body.Close()

	svg, _ := io.ReadAll(resp.Body)
	c.Data(resp.StatusCode, "image/svg+xml", svg)
}

// plantUMLEncode encodes PlantUML source as hex for the ~h URL format.
func plantUMLEncode(source string) string {
	return hex.EncodeToString([]byte(source))
}

// proxyD2 proxies diagram rendering to the D2 renderer container.
func (r *Router) proxyD2(c *gin.Context) {
	body, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.String(http.StatusBadRequest, "failed to read body")
		return
	}

	req, err := http.NewRequestWithContext(c.Request.Context(), "POST", "http://d2-renderer:3002/render", io.NopCloser(c.Request.Body))
	if err != nil {
		c.String(http.StatusInternalServerError, "failed to create request")
		return
	}
	_ = body // body already consumed by io.ReadAll; re-create from body bytes
	req.Body = io.NopCloser(bytes.NewReader(body))
	req.Header.Set("Content-Type", "text/plain")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		c.String(http.StatusBadGateway, "D2 renderer unreachable: %v", err)
		return
	}
	defer resp.Body.Close()

	svg, _ := io.ReadAll(resp.Body)
	c.Data(resp.StatusCode, "image/svg+xml", svg)
}
