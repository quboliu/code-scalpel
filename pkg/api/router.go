// Package api provides the HTTP router and handlers for the Core API.
package api

import (
	"bytes"
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"runtime/debug"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/contextmanager"
	agenttools "github.com/quboliu/code-scalpel/backend/pkg/agent/tools"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools"
	agentapi "github.com/quboliu/code-scalpel/backend/pkg/api/agent"
	artifactapi "github.com/quboliu/code-scalpel/backend/pkg/api/artifact"
	"github.com/quboliu/code-scalpel/backend/pkg/api/auth"
	codyapi "github.com/quboliu/code-scalpel/backend/pkg/api/cody"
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
	profilecardapi "github.com/quboliu/code-scalpel/backend/pkg/api/profilecard"
	"github.com/quboliu/code-scalpel/backend/pkg/api/project"
	routineapi "github.com/quboliu/code-scalpel/backend/pkg/api/routine"
	scriptassetapi "github.com/quboliu/code-scalpel/backend/pkg/api/scriptasset"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
	studioapi "github.com/quboliu/code-scalpel/backend/pkg/api/studio"
	"github.com/quboliu/code-scalpel/backend/pkg/api/upload"
	"github.com/quboliu/code-scalpel/backend/pkg/api/workspace"
	"github.com/quboliu/code-scalpel/backend/pkg/cache"
	"github.com/quboliu/code-scalpel/backend/pkg/diagramsets"
	"github.com/quboliu/code-scalpel/backend/pkg/dlp"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	graphlayout "github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	neo4jClient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/neo4jstore"
	"github.com/quboliu/code-scalpel/backend/pkg/hooks"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
	routinehandlers "github.com/quboliu/code-scalpel/backend/pkg/routine/handlers"
	"github.com/quboliu/code-scalpel/backend/pkg/scripts"
	s3Client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// Compile-time interface assertions.
var _ agent.ChatCompletionProvider = agentLLMAdapter{}
var _ agent.StreamingChatCompletionProvider = agentLLMAdapter{}

// fileTreeAdapter wraps files.Service to satisfy agenttools.FileTreeProvider.
type fileTreeAdapter struct {
	svc *files.Service
}

func (a *fileTreeAdapter) GetContentByProjectID(ctx context.Context, projectID, filePath string) (string, error) {
	return a.svc.GetContentByProjectID(ctx, projectID, filePath)
}

func (a *fileTreeAdapter) ListProjectFiles(ctx context.Context, projectID string) ([]agenttools.FileEntry, int, int, error) {
	flatFiles, totalFiles, totalDirs, err := a.svc.GetTreeFlat(ctx, projectID)
	if err != nil {
		return nil, 0, 0, err
	}
	entries := make([]agenttools.FileEntry, len(flatFiles))
	for i, f := range flatFiles {
		entries[i] = agenttools.FileEntry{
			Path: f.Path, Name: f.Name, IsDir: f.IsDir, Size: f.Size,
		}
	}
	return entries, totalFiles, totalDirs, nil
}

// agentLLMAdapter bridges generation.CompletionProvider to agent.CompletionProvider.
// When the inner provider also implements generation.FunctionCallingProvider,
// this adapter additionally satisfies agent.ChatCompletionProvider, enabling
// the agent loop's native tool_use mode.
type agentLLMAdapter struct {
	inner generationruntime.CompletionProvider
}

func (a agentLLMAdapter) Name() string    { return a.inner.Name() }
func (a agentLLMAdapter) Available() bool { return a.inner.Available() }

// Unwrap returns the underlying generation.CompletionProvider for tools that need it directly.
func (a agentLLMAdapter) Unwrap() any { return a.inner }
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

// SupportsToolUse returns true when the underlying provider supports function calling.
func (a agentLLMAdapter) SupportsToolUse() bool {
	_, ok := a.inner.(generationruntime.FunctionCallingProvider)
	return ok
}

// ChatComplete bridges agent.ChatCompletionRequest to generation.ChatCompletionRequest
// and converts the response back. Falls back to error if provider doesn't support FC.
func (a agentLLMAdapter) ChatComplete(ctx context.Context, req agent.ChatCompletionRequest) (*agent.ChatCompletionResult, error) {
	fcProvider, ok := a.inner.(generationruntime.FunctionCallingProvider)
	if !ok {
		return nil, fmt.Errorf("provider %s does not support function calling", a.inner.Name())
	}

	// Convert agent.Message → generation.ChatMessage
	genMsgs := make([]generationruntime.ChatMessage, 0, len(req.Messages)+1)

	// System prompt as first message
	systemPrompt := req.SystemPrompt
	if len(req.SystemPromptBlocks) > 0 {
		var parts []string
		for _, b := range req.SystemPromptBlocks {
			parts = append(parts, b.Text)
		}
		systemPrompt = joinStrings(parts, "\n\n")
	}
	if systemPrompt != "" {
		genMsgs = append(genMsgs, generationruntime.ChatMessage{
			Role:    "system",
			Content: generationruntime.TextContent(systemPrompt),
		})
	}

	// Conversation messages
	for _, m := range req.Messages {
		genMsg := agentMsgToGenMsg(m)
		genMsgs = append(genMsgs, genMsg...)
	}

	// Convert agent.ToolDefinition → generation.ToolDefinition
	var genTools []generationruntime.ToolDefinition
	for _, t := range req.Tools {
		genTools = append(genTools, generationruntime.ToolDefinition{
			Type: "function",
			Function: generationruntime.FunctionSchema{
				Name:        t.Name,
				Description: t.Description,
				Parameters:  t.InputSchema,
			},
		})
	}

	model := req.Model
	maxTokens := req.MaxTokens
	temperature := req.Temperature

	var toolChoice any
	if len(genTools) > 0 {
		toolChoice = "auto"
	}

	genReq := generationruntime.ChatCompletionRequest{
		Model:       model,
		Messages:    genMsgs,
		Tools:       genTools,
		ToolChoice:  toolChoice,
		MaxTokens:   maxTokens,
		Temperature: temperature,
	}

	genResult, err := fcProvider.CompleteChat(ctx, genReq)
	if err != nil {
		return nil, err
	}

	// Convert generation.ChatCompletionResult → agent.ChatCompletionResult
	content := genMsgToAgentBlocks(genResult.Message)

	var stopReason agent.StopReason
	switch genResult.FinishReason {
	case "tool_calls":
		stopReason = agent.StopReasonToolUse
	case "length":
		stopReason = agent.StopReasonMaxTokens
	default:
		stopReason = agent.StopReasonEndTurn
	}

	return &agent.ChatCompletionResult{
		Provider:         a.inner.Name(),
		Model:            model,
		Content:          content,
		StopReason:       stopReason,
		PromptTokens:     genResult.Usage.PromptTokens,
		CompletionTokens: genResult.Usage.CompletionTokens,
	}, nil
}

// agentMsgToGenMsg converts a single agent.Message to one or more generation.ChatMessage.
// A tool_result message produces one ChatMessage per tool_result block.
func agentMsgToGenMsg(m agent.Message) []generationruntime.ChatMessage {
	role := string(m.Role)

	switch m.Role {
	case agent.RoleAssistant:
		msg := generationruntime.ChatMessage{Role: role}
		var toolCalls []generationruntime.ToolCall
		var textParts []string
		for i := range m.Content {
			b := m.Content[i]
			switch b.Type {
			case "text":
				if b.Text != "" {
					textParts = append(textParts, b.Text)
				}
			case "tool_use":
				toolCalls = append(toolCalls, generationruntime.ToolCall{
					ID:   b.ToolUseID,
					Type: "function",
					Function: generationruntime.FunctionCall{
						Name:      b.ToolName,
						Arguments: string(b.Input),
					},
				})
			}
		}
		if len(textParts) > 0 {
			msg.Content = generationruntime.TextContent(joinStrings(textParts, "\n"))
		}
		msg.ToolCalls = toolCalls
		return []generationruntime.ChatMessage{msg}

	case agent.RoleTool:
		// Each tool_result block becomes its own ChatMessage with role=tool
		var msgs []generationruntime.ChatMessage
		for i := range m.Content {
			b := m.Content[i]
			if b.Type == "tool_result" {
				msgs = append(msgs, generationruntime.ChatMessage{
					Role:       "tool",
					Content:    generationruntime.TextContent(b.Content),
					ToolCallID: b.ToolUseIDRef,
				})
			}
		}
		return msgs

	default: // user, system
		text := agent.ExtractText(m.Content)
		return []generationruntime.ChatMessage{
			{Role: role, Content: generationruntime.TextContent(text)},
		}
	}
}

// genMsgToAgentBlocks converts a generation.ChatMessage to agent.ContentBlock slice.
func genMsgToAgentBlocks(msg generationruntime.ChatMessage) []agent.ContentBlock {
	var blocks []agent.ContentBlock

	if msg.Content != nil && *msg.Content != "" {
		blocks = append(blocks, agent.ContentBlock{
			Type: "text",
			Text: *msg.Content,
		})
	}

	for _, tc := range msg.ToolCalls {
		blocks = append(blocks, agent.ContentBlock{
			Type:      "tool_use",
			ToolUseID: tc.ID,
			ToolName:  tc.Function.Name,
			Input:     json.RawMessage(tc.Function.Arguments),
		})
	}

	return blocks
}

// joinStrings joins string slices with a separator.
func joinStrings(parts []string, sep string) string {
	if len(parts) == 0 {
		return ""
	}
	result := parts[0]
	for i := 1; i < len(parts); i++ {
		result += sep + parts[i]
	}
	return result
}

// SupportsStreaming returns true when the underlying provider supports
// fine-grained streaming with function calling.
func (a agentLLMAdapter) SupportsStreaming() bool {
	_, ok := a.inner.(generationruntime.StreamingFunctionCallingProvider)
	return ok
}

// ChatCompleteStream starts a streaming chat completion and returns a channel
// of agent.StreamEvent. Implements agent.StreamingChatCompletionProvider.
func (a agentLLMAdapter) ChatCompleteStream(ctx context.Context, req agent.ChatCompletionRequest) (<-chan agent.StreamEvent, error) {
	sfcProvider, ok := a.inner.(generationruntime.StreamingFunctionCallingProvider)
	if !ok {
		return nil, fmt.Errorf("provider %s does not support streaming function calling", a.inner.Name())
	}

	// Convert agent types to generation types (same as ChatComplete)
	genMsgs := make([]generationruntime.ChatMessage, 0, len(req.Messages)+1)

	systemPrompt := req.SystemPrompt
	if len(req.SystemPromptBlocks) > 0 {
		var parts []string
		for _, b := range req.SystemPromptBlocks {
			parts = append(parts, b.Text)
		}
		systemPrompt = joinStrings(parts, "\n\n")
	}
	if systemPrompt != "" {
		genMsgs = append(genMsgs, generationruntime.ChatMessage{
			Role:    "system",
			Content: generationruntime.TextContent(systemPrompt),
		})
	}
	for _, m := range req.Messages {
		genMsg := agentMsgToGenMsg(m)
		genMsgs = append(genMsgs, genMsg...)
	}

	var genTools []generationruntime.ToolDefinition
	for _, t := range req.Tools {
		genTools = append(genTools, generationruntime.ToolDefinition{
			Type: "function",
			Function: generationruntime.FunctionSchema{
				Name:        t.Name,
				Description: t.Description,
				Parameters:  t.InputSchema,
			},
		})
	}

	var toolChoice any
	if len(genTools) > 0 {
		toolChoice = "auto"
	}

	genReq := generationruntime.ChatCompletionRequest{
		Model:       req.Model,
		Messages:    genMsgs,
		Tools:       genTools,
		ToolChoice:  toolChoice,
		MaxTokens:   req.MaxTokens,
		Temperature: req.Temperature,
	}

	genEventCh, err := sfcProvider.CompleteChatStreamEvents(ctx, genReq)
	if err != nil {
		return nil, err
	}

	// Convert generation.ChatStreamEvent → agent.StreamEvent
	agentCh := make(chan agent.StreamEvent, 32)
	// Track tool call IDs by index (streaming sends index, agent needs ID)
	toolIDByIndex := make(map[int]string)

	go func() {
		defer close(agentCh)

		agentCh <- agent.StreamEvent{Type: "message_start"}

		for genEvent := range genEventCh {
			switch genEvent.Type {
			case "text_delta":
				agentCh <- agent.StreamEvent{
					Type: "text_delta",
					Text: genEvent.Text,
				}

			case "tool_use_start":
				toolIDByIndex[genEvent.ToolCallIndex] = genEvent.ToolCallID
				agentCh <- agent.StreamEvent{
					Type:      "tool_use_start",
					ToolUseID: genEvent.ToolCallID,
					ToolName:  genEvent.ToolName,
				}

			case "tool_use_delta":
				agentCh <- agent.StreamEvent{
					Type:      "tool_use_delta",
					ToolUseID: toolIDByIndex[genEvent.ToolCallIndex],
					InputJSON: genEvent.Arguments,
				}

			case "tool_use_end":
				agentCh <- agent.StreamEvent{
					Type:      "tool_use_end",
					ToolUseID: toolIDByIndex[genEvent.ToolCallIndex],
				}

			case "finish":
				var stopReason agent.StopReason
				switch genEvent.FinishReason {
				case "tool_calls":
					stopReason = agent.StopReasonToolUse
				case "length":
					stopReason = agent.StopReasonMaxTokens
				default:
					stopReason = agent.StopReasonEndTurn
				}
				agentCh <- agent.StreamEvent{
					Type:             "message_delta",
					StopReason:       stopReason,
					PromptTokens:     genEvent.Usage.PromptTokens,
					CompletionTokens: genEvent.Usage.CompletionTokens,
				}
				agentCh <- agent.StreamEvent{
					Type:             "message_end",
					StopReason:       stopReason,
					PromptTokens:     genEvent.Usage.PromptTokens,
					CompletionTokens: genEvent.Usage.CompletionTokens,
				}

			case "error":
				agentCh <- agent.StreamEvent{
					Type:  "error",
					Error: genEvent.Error,
				}
			}
		}
	}()

	return agentCh, nil
}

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
	profileCardService  *profilecardapi.Service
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
	graphService := graph.NewService(r.db, r.neo4jClient, r.cfg.Graph, r.cfg.Generation)
	if r.neo4jClient != nil {
		if sqlDB, err := r.db.DB(); err != nil {
			slog.Warn("failed to unwrap postgres DB for layout rebuild precomputer", "error", err)
		} else {
			graphService.WithLayoutPrecomputer(neo4jClient.NewLayoutPrecomputer(r.neo4jClient, sqlDB, neo4jClient.WithLayoutOptions(graphlayout.Options{
				StructuralPackageThreshold: r.cfg.Graph.LayoutStructuralPackageThreshold,
			})))
		}
	}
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
	artifactService := artifactapi.NewService(r.db, generationService, r.s3Client)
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

	// Unified agent engine with composite tool executor (Neo4j + Generation tools)
	if r.neo4jClient != nil {
		// Build provider registry — register all available LLM providers
		providerRegistry := agent.NewProviderRegistry()

		var firstLLMProvider generationruntime.CompletionProvider // for generation tools (backward compat)

		// Register DeepSeek (backward-compatible with DEEPSEEK_* env vars)
		if r.cfg.Generation.HasDeepSeekCredentials() {
			dsClient := generationruntime.NewDeepSeekClient(r.cfg.Generation)
			if dsClient != nil && dsClient.Available() {
				firstLLMProvider = dsClient
				llmModel := r.cfg.Generation.DefaultModel
				if llmModel == "" {
					llmModel = "deepseek-chat"
				}
				registerLLMProvider(providerRegistry, agent.ProviderEntry{
					Name: "deepseek", Provider: agentLLMAdapter{dsClient},
					Model: llmModel, ContextWindowSize: 128_000,
				})
			}
		}

		// Register OpenAI
		if key := r.cfg.Generation.OpenAIAPIKey; key != "" {
			c := generationruntime.NewOpenAIClient(generationruntime.OpenAIClientConfig{
				APIKey: key, Model: r.cfg.Generation.OpenAIModel,
				BaseURL:   r.cfg.Generation.OpenAIBaseURL,
				MaxTokens: 4096, Temperature: 0.2, ContextWindowSize: 128_000,
			})
			if c.Available() {
				if firstLLMProvider == nil {
					firstLLMProvider = c
				}
				registerLLMProvider(providerRegistry, agent.ProviderEntry{
					Name: "openai", Provider: agentLLMAdapter{c},
					Model: r.cfg.Generation.OpenAIModel, ContextWindowSize: 128_000,
				})
			}
		}

		// Register Claude (Anthropic)
		if key := r.cfg.Generation.ClaudeAPIKey; key != "" {
			c := generationruntime.NewAnthropicClient(generationruntime.AnthropicClientConfig{
				APIKey: key, Model: r.cfg.Generation.ClaudeModel,
				BaseURL:   r.cfg.Generation.ClaudeBaseURL,
				MaxTokens: 4096, Temperature: 0.2, ContextWindowSize: 200_000,
			})
			if c.Available() {
				if firstLLMProvider == nil {
					firstLLMProvider = c
				}
				registerLLMProvider(providerRegistry, agent.ProviderEntry{
					Name: "claude", Provider: agentLLMAdapter{c},
					Model: r.cfg.Generation.ClaudeModel, ContextWindowSize: 200_000,
				})
			}
		}

		// Register Qwen (DashScope)
		if key := r.cfg.Generation.QwenAPIKey; key != "" {
			c := generationruntime.NewQwenClient(generationruntime.OpenAIClientConfig{
				APIKey: key, Model: r.cfg.Generation.QwenModel,
				BaseURL:   r.cfg.Generation.QwenBaseURL,
				MaxTokens: 4096, Temperature: 0.2, ContextWindowSize: 128_000,
			})
			if c.Available() {
				if firstLLMProvider == nil {
					firstLLMProvider = c
				}
				registerLLMProvider(providerRegistry, agent.ProviderEntry{
					Name: "qwen", Provider: agentLLMAdapter{c},
					Model: r.cfg.Generation.QwenModel, ContextWindowSize: 128_000,
				})
			}
		}

		// Register MiniMax
		if key := r.cfg.Generation.MiniMaxAPIKey; key != "" {
			c := generationruntime.NewMiniMaxClient(generationruntime.OpenAIClientConfig{
				APIKey: key, Model: r.cfg.Generation.MiniMaxModel,
				BaseURL:   r.cfg.Generation.MiniMaxBaseURL,
				MaxTokens: 4096, Temperature: 0.2, ContextWindowSize: 128_000,
			})
			if c.Available() {
				if firstLLMProvider == nil {
					firstLLMProvider = c
				}
				registerLLMProvider(providerRegistry, agent.ProviderEntry{
					Name: "minimax", Provider: agentLLMAdapter{c},
					Model: r.cfg.Generation.MiniMaxModel, ContextWindowSize: 128_000,
				})
			}
		}

		// Register GLM (ZhipuAI)
		if key := r.cfg.Generation.GLMAPIKey; key != "" {
			c := generationruntime.NewGLMClient(generationruntime.OpenAIClientConfig{
				APIKey: key, Model: r.cfg.Generation.GLMModel,
				BaseURL:   r.cfg.Generation.GLMBaseURL,
				MaxTokens: 4096, Temperature: 0.2, ContextWindowSize: 128_000,
			})
			if c.Available() {
				if firstLLMProvider == nil {
					firstLLMProvider = c
				}
				registerLLMProvider(providerRegistry, agent.ProviderEntry{
					Name: "glm", Provider: agentLLMAdapter{c},
					Model: r.cfg.Generation.GLMModel, ContextWindowSize: 128_000,
				})
			}
		}

		// Register custom/self-hosted provider
		if url := r.cfg.Generation.CustomLLMBaseURL; url != "" {
			name := r.cfg.Generation.CustomLLMName
			if name == "" {
				name = "custom"
			}
			c := generationruntime.NewOpenAICompatibleClient(generationruntime.OpenAIClientConfig{
				Name: name, APIKey: r.cfg.Generation.CustomLLMAPIKey,
				Model: r.cfg.Generation.CustomLLMModel, BaseURL: url,
				MaxTokens: 4096, Temperature: 0.2,
				ContextWindowSize: r.cfg.Generation.CustomLLMCtxSize,
			})
			if c.Available() {
				if firstLLMProvider == nil {
					firstLLMProvider = c
				}
				registerLLMProvider(providerRegistry, agent.ProviderEntry{
					Name: name, Provider: agentLLMAdapter{c},
					Model:             r.cfg.Generation.CustomLLMModel,
					ContextWindowSize: r.cfg.Generation.CustomLLMCtxSize,
				})
			}
		}

		// Apply per-component bindings from config
		for _, comp := range agent.AllComponents {
			if p, _ := r.cfg.Generation.ComponentBinding(comp); p != "" {
				_ = providerRegistry.SetBinding(comp, p)
			}
		}

		llmProvider := firstLLMProvider // for generation tools backward compat

		if providerRegistry.Len() > 0 {
			sessionStore := agent.NewSessionStore(r.db)

			// Build unified ToolRegistry with all tools (graph + generation)
			registry := agent.NewToolRegistry()
			agenttools.RegisterGraphTools(registry, r.neo4jClient, &fileTreeAdapter{svc: filesService})
			agenttools.RegisterGenerationTools(registry, &agenttools.GenerationDeps{
				DB:    r.db,
				S3:    r.s3Client,
				LLM:   llmProvider,
				Cfg:   r.cfg.Generation,
				Store: sessionStore,
			})

			// Draw V3 DrawAgent — register diagram-specific tools onto the
			// same registry; the SKILL.md whitelist filters what the agent
			// can actually call. LLM tools receive their provider per-call.
			drawtools.RegisterDrawTools(registry, drawtools.Deps{
				DiagramService: diagramSetService,
			})

			// Create executor backed by registry
			neo4jExecutor := agent.NewNeo4jToolExecutor(r.neo4jClient, filesService)
			neo4jExecutor.SetRegistry(registry)

			agentEngine := agent.NewEngineWithRegistry(
				providerRegistry,
				neo4jExecutor,
				sessionStore,
				r.cfg.Agent,
			)
			agentEngine.SetMemoryStore(agent.NewPGMemoryStore(memoryStore))
			r.agentEngine = agentEngine

			// Unified conversation memory (ADR 0016 §六, task step 0c). Inject the
			// store + windowing/conversion closures over the contextmanager
			// subpackage; the loop stays free of that import (avoids a cycle). The
			// budget mirrors the agent context-window config with a compact buffer
			// of headroom so we window before hitting the wall.
			convStore := agent.NewConversationStore(r.db)
			convBudget := contextmanager.Budget{
				ContextLimit:  r.cfg.Agent.ContextWindowSize,
				OutputReserve: r.cfg.Agent.ReservedOutputTokens,
				CompactBuffer: 25_000,
			}
			agentEngine.SetConversationMemory(
				convStore,
				func(history []agent.Message) []agent.Message {
					return contextmanager.WindowToBudget(history, convBudget)
				},
				contextmanager.ToLLMMessages,
			)

			// Phase 2 compaction (ADR 0016 §六). When the loaded history (after the
			// last compact boundary) is still over budget, summarize the older turn
			// groups via the cheap model and record a new boundary, keeping the most
			// recent groups verbatim — superseding Phase 1's "drop oldest" so long
			// sessions keep their gist. The Compactor shares convBudget so its trigger
			// threshold matches windowing. Summarizer runs on the engine's own LLM
			// with the 9-section CC template; failures fall back to windowing and trip
			// a 3-strike circuit breaker inside the loop.
			compactor := &contextmanager.Compactor{
				Budget:           convBudget,
				KeepRecentGroups: 4,
				Summarize: func(ctx context.Context, older []agent.Message) (string, error) {
					return agentEngine.SummarizeHistory(ctx, older, contextmanager.CompactSummaryInstructions)
				},
			}
			agentEngine.SetCompactor(
				contextmanager.MessagesAfterCompactBoundary,
				func(ctx context.Context, history []agent.Message) (agent.Message, []agent.Message, bool, error) {
					if !compactor.ShouldCompact(history) {
						return agent.Message{}, nil, false, nil
					}
					res, err := compactor.Compact(ctx, history)
					if err != nil {
						return agent.Message{}, nil, false, err
					}
					return res.Boundary, res.Recent, res.Compacted, nil
				},
				contextmanager.BoundaryToReplayMessages,
				3,
			)
			// ADR 0016 Step 1：把统一引擎注入 drawchat，使其 AI 对话路由进 store-backed
			// 循环（drawtools 工具化 ReAct + 跨轮记忆）。仅当本轮带真 UUID conversation_id
			// 才启用；否则 drawChatService 回落旧单发路径（strangler，不破坏现役 Draw）。
			drawChatService.WithAgentEngine(agentEngine)
			docCreationService.WithDocAgentRunner(doccreationapi.NewEngineDocAgentRunner(agentEngine, r.cfg.Agent.MaxTimeout))
			agentHandler := agentapi.NewHandler(agentEngine, r.cfg.Generation).WithMemoryStore(memoryStore)
			agentHandler.RegisterRoutes(rg, authMiddleware)

			// Cody (top-level global agent)
			agenttools.RegisterPlatformTools(registry, &agenttools.PlatformDeps{
				DB:     r.db,
				Memory: memoryStore,
				// Progressive-disclosure skill tools (ADR 0016 §九 Q7): same
				// store-backed skills table the `/` command surface reads.
				Skills: sessionStore,
			})
			codyEngine := agent.NewCodyEngine(agentEngine, r.db)
			codyHandler := codyapi.NewHandler(codyEngine)
			codyHandler.RegisterRoutes(rg, authMiddleware)
			codyHandler.RegisterPublicRoutes(rg, publicCodyRateLimit)

			// 定时例程（Routine）体系（task 202606100327, ADR 0017）。
			// 调度器作为 server 后台 goroutine 运行（engine/launcher 在此进程内）。
			routineHandlers := routine.NewHandlerRegistry()
			routineHandlers.MustRegister(&routinehandlers.AutomationDigest{})
			routineHandlers.MustRegister(&routinehandlers.LexiconRefresh{})
			routineHandlers.MustRegister(&routinehandlers.HealthDigest{})
			if platformID, err := assetcore.PlatformOwnerID(r.db); err != nil {
				slog.Error("failed to resolve platform owner for routine seeds", "error", err)
			} else if err := routinehandlers.EnsureSystemSeeds(context.Background(), r.db, platformID); err != nil {
				slog.Error("failed to seed system routines", "error", err)
			}
			// agentic 例程未声明 toolset 时的 A 档安全默认 = 注册表里全部只读工具
			// （写自己地盘类工具后续显式放开；例程管理工具永不在其中——防自我复制）。
			toolReg := registry
			readOnlyDefault := func() []string {
				m := map[string]bool{}
				for _, t := range toolReg.List() {
					m[t.Name()] = t.IsReadOnly()
				}
				return routine.ReadOnlyNames(m)
			}
			routineDispatch := routine.NewRunDispatcher(r.db, routineHandlers, agentEngine, routine.HandlerDeps{DB: r.db}, readOnlyDefault)
			r.routineService = routine.NewService(r.db, routineHandlers, routineDispatch)
			r.routineScheduler = routine.NewScheduler(r.db, routineDispatch, slog.Default())
			routineapi.NewHandler(r.routineService).RegisterRoutes(rg, authMiddleware)
			// 例程管理工具只挂交互 Cody（registry 由 loop 按引用共享，引擎构造后再注册即生效）。
			// Run 面用只读 allowlist，这些写工具非只读自动被排除——防自我复制（ADR 0017 决策五/六）。
			agenttools.RegisterRoutineTools(registry, r.routineService)

			// Wire agentic QA pipeline into graph service
			// Reuses the same Neo4j tool executor for QA tool-use loop
			embProvider := generationruntime.NewOpenAIEmbeddingClient(r.cfg.Embedding)
			// SearchReader seam (task 202606081408 S-1): RAG depends on the query
			// seam, not the concrete Neo4j client; one prod adapter reused below.
			qaSearch := neo4jstore.NewSearchAdapter(r.neo4jClient)
			var qaRetriever *rag.HybridRetriever
			if embProvider != nil && embProvider.Available() {
				qaRetriever = rag.NewHybridRetriever(qaSearch, embProvider)
			}

			// hybrid_retrieve tool (ADR 0016 §十 零功能损失; 降级审查 #1+#2): expose the
			// legacy rag path's three-way hybrid retrieval (vector + keyword + graph, RRF-
			// fused) to the unified QA loop. Built ALWAYS — even with no embedding creds —
			// so the QA loop always has the capability; HybridRetriever.Retrieve gracefully
			// skips the vector leg when the provider is unavailable (keyword + graph only),
			// matching the legacy retriever's behavior. Same neo4jClient + embProvider as
			// the rag pipeline above: one retrieval implementation, reused, never rewritten.
			hybridRetriever := qaRetriever
			if hybridRetriever == nil {
				if embProvider != nil {
					hybridRetriever = rag.NewHybridRetriever(qaSearch, embProvider)
				} else {
					hybridRetriever = rag.NewHybridRetriever(qaSearch, nil)
				}
			}
			agenttools.RegisterHybridRetrieveTool(registry, hybridRetriever)

			// Unified-loop QA path (ADR 0016 §三/§七). The bespoke rag.AgentQAPipeline
			// was retired (Step 5); the unified store-backed loop owns streaming QA
			// (graph-query tool set, surface='qa', per-thread memory), with a
			// text-to-Cypher stream as the no-runner fallback. qaRetriever above still
			// backs the hybrid_retrieve tool the unified loop uses.
			graphService.SetUnifiedQARunner(agentEngine, convStore)
		}
	}

	var profileCardRunner profilecardapi.AgentRunner
	if r.agentEngine != nil {
		profileCardRunner = r.agentEngine
	}
	r.profileCardService = profilecardapi.NewService(r.db, profileCardRunner, r.cfg.Agent.MaxTimeout)
	profileCardHandler := profilecardapi.NewHandler(r.profileCardService)
	profileCardHandler.RegisterRoutes(rg, authMiddleware)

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
	if r.profileCardService != nil {
		if err := r.profileCardService.RecoverStale(ctx); err != nil {
			slog.Warn("profile card stale recovery failed", "error", err)
		}
	}
	if r.agentEngine != nil && r.profileCardService != nil {
		r.subscribeProfileCardGeneration(ctx)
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

func (r *Router) subscribeProfileCardGeneration(ctx context.Context) {
	pl := queue.NewPayloadListener(r.cfg.Database.DSN(), queue.JobCompletedChannel)
	go func() {
		defer func() {
			if err := recover(); err != nil {
				slog.Error("profile_card.auto_trigger_panic", "panic", err, "stack", string(debug.Stack()))
			}
		}()
		pl.Listen(ctx, func(projectID string) {
			defer func() {
				if err := recover(); err != nil {
					slog.Error("profile_card.auto_trigger_callback_panic", "project_id", projectID, "panic", err, "stack", string(debug.Stack()))
				}
			}()
			pid, err := uuid.Parse(projectID)
			if err != nil {
				slog.Warn("profile card auto-generation trigger received invalid project id", "project_id", projectID, "error", err)
				return
			}
			if _, err := r.profileCardService.TriggerAuto(ctx, pid); err != nil {
				slog.Warn("profile card auto-generation trigger failed", "project_id", projectID, "error", err)
			}
		})
	}()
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

// registerLLMProvider 注册 LLM provider 并对失败响亮报错（v2 D1：不支持
// tool_use 的 provider 在注册阶段被 ProviderRegistry 硬性拒绝，绝不静默
// 丢弃——配置了某个 provider 却注册失败属于部署级错误，必须在日志可见）。
func registerLLMProvider(reg *agent.ProviderRegistry, entry agent.ProviderEntry) {
	if err := reg.Register(entry); err != nil {
		slog.Error("LLM provider 注册被拒绝", "provider", entry.Name, "error", err)
	}
}
