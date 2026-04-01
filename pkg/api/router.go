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
	agenttools "github.com/quboliu/code-scalpel/backend/pkg/agent/tools"
	agentapi "github.com/quboliu/code-scalpel/backend/pkg/api/agent"
	artifactapi "github.com/quboliu/code-scalpel/backend/pkg/api/artifact"
	"github.com/quboliu/code-scalpel/backend/pkg/api/auth"
	"github.com/quboliu/code-scalpel/backend/pkg/api/files"
	"github.com/quboliu/code-scalpel/backend/pkg/api/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/api/graph"
	"github.com/quboliu/code-scalpel/backend/pkg/api/job"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/api/observability"
	"github.com/quboliu/code-scalpel/backend/pkg/api/profile"
	"github.com/quboliu/code-scalpel/backend/pkg/api/project"
	"github.com/quboliu/code-scalpel/backend/pkg/api/template"
	"github.com/quboliu/code-scalpel/backend/pkg/api/upload"
	"github.com/quboliu/code-scalpel/backend/pkg/api/workspace"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	neo4jClient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
	s3Client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// agentLLMAdapter bridges generation.CompletionProvider to agent.CompletionProvider.
type agentLLMAdapter struct {
	inner generationruntime.CompletionProvider
}

func (a agentLLMAdapter) Name() string      { return a.inner.Name() }
func (a agentLLMAdapter) Available() bool    { return a.inner.Available() }
func (a agentLLMAdapter) Complete(ctx context.Context, req agent.CompletionRequest) (*agent.CompletionResult, error) {
	result, err := a.inner.Complete(ctx, generationruntime.CompletionRequest{
		Model:        req.Model,
		SystemPrompt: req.SystemPrompt,
		UserPrompt:   req.UserPrompt,
	})
	if err != nil {
		return nil, err
	}
	return &agent.CompletionResult{
		Provider:         result.Provider,
		Model:            result.Model,
		Content:          result.Content,
		FinishReason:     result.FinishReason,
		PromptTokens:     result.Usage.PromptTokens,
		CompletionTokens: result.Usage.CompletionTokens,
		TotalTokens:      result.Usage.TotalTokens,
	}, nil
}

// Router holds all the dependencies for the API router.
type Router struct {
	db                  *gorm.DB
	cfg                 *config.Config
	neo4jClient         *neo4jClient.Client
	s3Client            *s3Client.Client
	graphSvc            *graph.Service
	generationProcessor *generationruntime.Processor
}

// NewRouter creates a new Router with all dependencies.
func NewRouter(db *gorm.DB, cfg *config.Config, neo4j *neo4jClient.Client, s3 *s3Client.Client) *Router {
	return &Router{
		db:          db,
		cfg:         cfg,
		neo4jClient: neo4j,
		s3Client:    s3,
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
	publicAuthRateLimit := middleware.NewRateLimiter("auth_public", 0.5, 5, middleware.RateLimitByIP).Middleware()
	overviewRateLimit := middleware.NewRateLimiter("observability_overview", 0.2, 6, middleware.RateLimitByUserOrIP).Middleware()

	// Create services
	authService := auth.NewService(r.db, r.cfg.JWT)
	projectService := project.NewService(r.db)
	jobService := job.NewService(r.db, r.s3Client)
	observabilityService := observability.NewService(r.db, r.cfg.Observability, r.neo4jClient, r.s3Client)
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
	templateService := template.NewService(r.db)
	generationService := generation.NewService(r.db, r.cfg.Generation)
	profileService := profile.NewService(r.db)
	artifactService := artifactapi.NewService(r.db, generationService, r.s3Client)
	r.generationProcessor = generationruntime.NewProcessor(r.db, r.cfg.Generation, r.s3Client)

	// Create handlers
	authHandler := auth.NewHandler(authService)
	projectHandler := project.NewHandler(projectService)
	jobHandler := job.NewHandler(jobService)
	observabilityHandler := observability.NewHandler(observabilityService)
	uploadHandler := upload.NewHandler(uploadService)
	graphHandler := graph.NewHandler(graphService)
	filesHandler := files.NewHandler(filesService)
	templateHandler := template.NewHandler(templateService)
	generationHandler := generation.NewHandler(generationService)
	profileHandler := profile.NewHandler(profileService)
	artifactHandler := artifactapi.NewHandler(artifactService)

	// Register routes
	authHandler.RegisterRoutes(rg, authMiddleware, publicAuthRateLimit)
	projectHandler.RegisterRoutes(rg, authMiddleware)
	jobHandler.RegisterRoutes(rg, authMiddleware)
	jobHandler.RegisterProjectRoutes(rg, authMiddleware)
	observabilityHandler.RegisterRoutes(rg, authMiddleware, overviewRateLimit)
	uploadHandler.RegisterRoutes(rg, authMiddleware)
	graphHandler.RegisterRoutes(rg, authMiddleware)
	filesHandler.RegisterRoutes(rg, authMiddleware)
	templateHandler.RegisterRoutes(rg, authMiddleware)
	generationHandler.RegisterRoutes(rg, authMiddleware)
	profileHandler.RegisterRoutes(rg, authMiddleware)
	artifactHandler.RegisterRoutes(rg, authMiddleware)

	// Workspace (codeset-template bindings)
	workspaceService := workspace.NewService(r.db)
	workspaceHandler := workspace.NewHandler(workspaceService)
	workspaceHandler.RegisterRoutes(rg, authMiddleware)

	// Unified agent engine with composite tool executor (Neo4j + Generation tools)
	if r.neo4jClient != nil {
		var llmProvider generationruntime.CompletionProvider
		if r.cfg.Generation.HasDeepSeekCredentials() {
			llmProvider = generationruntime.NewDeepSeekClient(r.cfg.Generation)
		}
		if llmProvider != nil && llmProvider.Available() {
			sessionStore := agent.NewSessionStore(r.db)

			// Build unified ToolRegistry with all tools (graph + generation)
			registry := agent.NewToolRegistry()
			agenttools.RegisterGraphTools(registry, r.neo4jClient, filesService)
			agenttools.RegisterGenerationTools(registry, &agenttools.GenerationDeps{
				DB:    r.db,
				S3:    r.s3Client,
				LLM:   llmProvider,
				Cfg:   r.cfg.Generation,
				Store: sessionStore,
			})

			// Create executor backed by registry
			neo4jExecutor := agent.NewNeo4jToolExecutor(r.neo4jClient, filesService)
			neo4jExecutor.SetRegistry(registry)

			llmModel := r.cfg.Generation.DefaultModel
			if llmModel == "" {
				llmModel = "deepseek-chat"
			}
			agentEngine := agent.NewEngine(
				agentLLMAdapter{llmProvider},
				llmModel,
				neo4jExecutor,
				sessionStore,
				r.cfg.Agent,
			)
			agentHandler := agentapi.NewHandler(agentEngine)
			agentHandler.RegisterRoutes(rg, authMiddleware)

			// Wire agentic QA pipeline into graph service
			// Reuses the same Neo4j tool executor for QA tool-use loop
			embProvider := generationruntime.NewOpenAIEmbeddingClient(r.cfg.Embedding)
			var qaRetriever *rag.HybridRetriever
			var qaAssembler *rag.ContextAssembler
			if embProvider != nil && embProvider.Available() {
				qaRetriever = rag.NewHybridRetriever(r.neo4jClient, embProvider)
				qaAssembler = rag.NewContextAssembler(filesService, r.neo4jClient, 12000)
			}
			agentQAPipeline := rag.NewAgentQAPipeline(
				llmProvider, llmModel, neo4jExecutor,
				qaRetriever, qaAssembler,
			)
			graphService.SetAgentQAPipeline(agentQAPipeline)
		}
	}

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

