package api

import (
	"context"
	"log/slog"

	"github.com/gin-gonic/gin"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/contextmanager"
	agenttools "github.com/quboliu/code-scalpel/backend/pkg/agent/tools"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools"
	agentapi "github.com/quboliu/code-scalpel/backend/pkg/api/agent"
	codyapi "github.com/quboliu/code-scalpel/backend/pkg/api/cody"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	doccreationapi "github.com/quboliu/code-scalpel/backend/pkg/api/doccreation"
	"github.com/quboliu/code-scalpel/backend/pkg/api/drawchat"
	"github.com/quboliu/code-scalpel/backend/pkg/api/files"
	"github.com/quboliu/code-scalpel/backend/pkg/api/graph"
	routineapi "github.com/quboliu/code-scalpel/backend/pkg/api/routine"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
	routinehandlers "github.com/quboliu/code-scalpel/backend/pkg/routine/handlers"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

type agentRuntimeDeps struct {
	authMiddleware      gin.HandlerFunc
	publicCodyRateLimit gin.HandlerFunc
	filesService        *files.Service
	diagramSetService   *diagramset.Service
	drawChatService     *drawchat.Service
	docCreationService  *doccreationapi.Service
	graphService        *graph.Service
	graphReadModel      agenttools.GraphReadModel
	graphSearch         query.SearchReader
	memoryStore         *memorycore.Store
}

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

func (r *Router) registerAgentRuntime(rg *gin.RouterGroup, deps agentRuntimeDeps) {
	if r.neo4jClient == nil {
		return
	}

	providers := buildProviderRegistry(r.cfg.Generation, r.runtimeConfig)
	providerRegistry := providers.registry
	llmProvider := providers.firstLLMProvider // for generation tools backward compat

	if providerRegistry.Len() == 0 {
		return
	}

	sessionStore := agent.NewSessionStore(r.db)

	// Build unified ToolRegistry with all tools (graph + generation).
	registry := agent.NewToolRegistry()
	agenttools.RegisterGraphTools(registry, deps.graphReadModel, &fileTreeAdapter{svc: deps.filesService})
	agenttools.RegisterGenerationTools(registry, &agenttools.GenerationDeps{
		DB:    r.db,
		S3:    r.s3Client,
		LLM:   llmProvider,
		Cfg:   r.cfg.Generation,
		Store: sessionStore,
	})

	// Draw V3 DrawAgent: the SKILL.md whitelist filters what the agent can
	// actually call. LLM tools receive their provider per-call.
	drawtools.RegisterDrawTools(registry, drawtools.Deps{
		DiagramService: deps.diagramSetService,
	})

	toolExecutor := agent.NewRegistryToolExecutor(registry)

	agentEngine := agent.NewEngineWithRegistry(
		providerRegistry,
		toolExecutor,
		sessionStore,
		r.cfg.Agent,
	)
	agentEngine.UseToolMiddleware(&agent.ProjectAccessMiddleware{DB: r.db})
	agentEngine.SetMemoryStore(agent.NewPGMemoryStore(deps.memoryStore))
	r.agentEngine = agentEngine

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

	deps.drawChatService.WithAgentEngine(agentEngine)
	deps.docCreationService.WithDocAgentRunner(doccreationapi.NewEngineDocAgentRunner(agentEngine, r.cfg.Agent.MaxTimeout))
	agentHandler := agentapi.NewHandler(agentEngine, r.cfg.Generation).
		WithMemoryStore(deps.memoryStore).
		WithRuntimeConfig(r.runtimeConfig).
		// R9（task 202607120521）：6 条平台全局配置写入端点（flags / provider-bindings /
		// tool-routes / config.{generation,embedding,vision}）此前任何注册用户都能打。
		// 其中 config/generation 写的是含 **LLM API key 与 endpoint** 的全局 runtime_configs——
		// 指向攻击者 endpoint 即可截获全平台所有用户的 prompt。注入 admin 判定器后 fail-closed。
		WithAdminChecker(authz.NewGormAdminChecker(r.db))
	agentHandler.RegisterRoutes(rg, deps.authMiddleware)

	agenttools.RegisterPlatformTools(registry, &agenttools.PlatformDeps{
		DB:     r.db,
		Memory: deps.memoryStore,
		Skills: sessionStore,
	})
	codyEngine := agent.NewCodyEngine(agentEngine, r.db)
	codyHandler := codyapi.NewHandler(codyEngine)
	codyHandler.RegisterRoutes(rg, deps.authMiddleware)
	codyHandler.RegisterPublicRoutes(rg, deps.publicCodyRateLimit)

	r.registerRoutineRuntime(rg, deps.authMiddleware, registry, agentEngine)
	r.registerUnifiedQARuntime(registry, agentEngine, convStore, deps.graphService, deps.graphSearch)
}

func (r *Router) registerRoutineRuntime(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc, registry *agent.ToolRegistry, agentEngine *agent.Engine) {
	routineHandlers := routine.NewHandlerRegistry()
	routineHandlers.MustRegister(&routinehandlers.AutomationDigest{})
	routineHandlers.MustRegister(&routinehandlers.LexiconRefresh{})
	routineHandlers.MustRegister(&routinehandlers.HealthDigest{})
	if platformID, err := assetcore.PlatformOwnerID(r.db); err != nil {
		slog.Error("failed to resolve platform owner for routine seeds", "error", err)
	} else if err := routinehandlers.EnsureSystemSeeds(context.Background(), r.db, platformID); err != nil {
		slog.Error("failed to seed system routines", "error", err)
	}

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

	// Routine management tools only attach to interactive Cody. Run-side
	// read-only allowlists exclude these write tools, preventing self-replication.
	agenttools.RegisterRoutineTools(registry, r.routineService)
}

func (r *Router) registerUnifiedQARuntime(registry *agent.ToolRegistry, agentEngine *agent.Engine, convStore *agent.ConversationStore, graphService *graph.Service, graphSearch query.SearchReader) {
	embProvider := runtimeconfig.NewDynamicEmbeddingProvider(r.runtimeConfig)
	var qaRetriever *rag.HybridRetriever
	if embProvider != nil && embProvider.Available() {
		qaRetriever = rag.NewHybridRetriever(graphSearch, embProvider)
	}

	hybridRetriever := qaRetriever
	if hybridRetriever == nil {
		if embProvider != nil {
			hybridRetriever = rag.NewHybridRetriever(graphSearch, embProvider)
		} else {
			hybridRetriever = rag.NewHybridRetriever(graphSearch, nil)
		}
	}
	agenttools.RegisterHybridRetrieveTool(registry, hybridRetriever)

	graphService.SetUnifiedQARunner(agentEngine, convStore)
}
