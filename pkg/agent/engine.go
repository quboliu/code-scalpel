package agent

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"golang.org/x/sync/errgroup"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// sessionToResult converts an AgentSession model to a SessionResult.
func sessionToResult(s models.AgentSession) SessionResult {
	r := SessionResult{
		ID:                    s.ID,
		ProjectID:             s.ProjectID,
		TaskType:              s.TaskType,
		Strategy:              s.Strategy,
		Status:                string(s.Status),
		StepCount:             s.StepCount,
		Result:                s.Result,
		ErrorMsg:              s.ErrorMsg,
		SkillID:               s.SkillID,
		ArtifactID:            s.ArtifactID,
		OutputFormat:          s.OutputFormat,
		OutputLanguage:        s.OutputLanguage,
		TotalDurationMs:       s.TotalDurationMs,
		TotalToolCalls:        s.TotalToolCalls,
		TotalToolErrors:       s.TotalToolErrors,
		TotalPromptTokens:     s.TotalPromptTokens,
		TotalCompletionTokens: s.TotalCompletionTokens,
		ParentSessionID:       s.ParentSessionID,
		RelayChainID:          s.RelayChainID,
		RelaySequence:         s.RelaySequence,
		CreatedAt:             s.CreatedAt,
		CompletedAt:           s.CompletedAt,
	}
	if s.SkillID != nil {
		r.SkillSlug = s.Strategy // Strategy field stores the deck slug
	}
	return r
}

// Engine is the ReAct-based analysis engine.
type Engine struct {
	planner      *Planner
	executor     ToolExecutor
	synthesizer  *Synthesizer
	evaluator    *Evaluator
	relay        *SessionRelay
	store        *SessionStore
	cfg          config.AgentConfig
	events       *broadcaster
	contextMgr   *ContextManager
	loop         *AgentLoop // Unified agent loop (native tool_use + Planner fallback)
	featureFlags *FeatureFlags
	hookMgr      *HookManager
	memoryStore  MemoryStore
	registry     *ProviderRegistry // Multi-LLM provider registry
}

// NewEngine creates an engine with a single LLM provider (backward-compatible entry point).
// It wraps the provider in a ProviderRegistry and delegates to NewEngineWithRegistry.
func NewEngine(llm CompletionProvider, model string, executor ToolExecutor, store *SessionStore, cfg config.AgentConfig) *Engine {
	reg := NewProviderRegistry()
	_ = reg.Register(ProviderEntry{
		Name:     llm.Name(),
		Provider: llm,
		Model:    model,
		Priority: 0,
	})
	return NewEngineWithRegistry(reg, executor, store, cfg)
}

// NewEngineWithRegistry creates an engine with multiple LLM providers.
// Each sub-component (AgentLoop, Planner, Synthesizer, Evaluator, SessionRelay)
// resolves its own provider from the registry via per-component bindings.
func NewEngineWithRegistry(registry *ProviderRegistry, executor ToolExecutor, store *SessionStore, cfg config.AgentConfig) *Engine {
	events := newBroadcaster()
	contextMgr := NewContextManager(cfg.TokenBudget)

	// Build tool registry from executor if it has one
	var toolRegistry *ToolRegistry
	if neo4jExec, ok := executor.(*Neo4jToolExecutor); ok {
		toolRegistry = neo4jExec.Registry()
	}
	if toolRegistry == nil {
		toolRegistry = NewToolRegistry()
	}

	// Load feature flags (optional config file)
	ff := NewFeatureFlags()
	_ = ff.LoadFromFile(".code-scalpel/flags.json")

	// Load hooks (optional config file)
	hookMgr := NewHookManager()
	_ = hookMgr.LoadFromFile(".code-scalpel/hooks.json")

	// Initialize safety classifier and permission store
	safetyClassifier := NewSafetyClassifier()
	permissionStore := NewPermissionStore(RoleAdmin) // default admin for now

	// Resolve per-component providers from registry
	loopEntry, _ := registry.ForComponent(ComponentLoop)
	plannerEntry, _ := registry.ForComponent(ComponentPlanner)
	synthEntry, _ := registry.ForComponent(ComponentSynthesizer)
	relayEntry, _ := registry.ForComponent(ComponentRelay)

	loop := NewAgentLoop(loopEntry.Provider, loopEntry.Model, toolRegistry, executor, store, events, contextMgr, cfg)
	loop.featureFlags = ff
	loop.hookMgr = hookMgr
	loop.safetyClassifier = safetyClassifier
	loop.permissionStore = permissionStore
	loop.providerRegistry = registry
	loop.contextWindowMgr.SetProviderRegistry(registry)

	// Initialize memory store
	var memStore MemoryStore
	if cfg.MemoryEnabled {
		memStore = NewFileMemoryStore(cfg.MemoryBasePath)
		loop.memoryStore = memStore
		slog.Info("agent: memory store enabled", "path", cfg.MemoryBasePath)
	}

	e := &Engine{
		planner:      NewPlanner(plannerEntry.Provider, plannerEntry.Model),
		executor:     executor,
		synthesizer:  NewSynthesizer(synthEntry.Provider, synthEntry.Model),
		relay:        NewSessionRelay(store, relayEntry.Provider, relayEntry.Model),
		store:        store,
		cfg:          cfg,
		events:       events,
		contextMgr:   contextMgr,
		loop:         loop,
		featureFlags: ff,
		hookMgr:      hookMgr,
		memoryStore:  memStore,
		registry:     registry,
	}
	if cfg.EnableEvaluation {
		evalEntry, _ := registry.ForComponent(ComponentEvaluator)
		e.evaluator = NewEvaluator(evalEntry.Provider, evalEntry.Model)
	}
	return e
}

// ProviderRegistry returns the engine's provider registry.
func (e *Engine) ProviderRegistry() *ProviderRegistry {
	return e.registry
}

// SetConversationMemory wires the unified conversation store plus the windowing
// and row-conversion closures into the underlying loop (ADR 0016 §六, task step
// 0c). The closures are supplied by the API wiring layer over the
// pkg/agent/contextmanager subpackage to avoid an import cycle. When unset, the
// loop stays in legacy single-turn mode.
func (e *Engine) SetConversationMemory(
	store *ConversationStore,
	windowFn func(history []Message) []Message,
	toLLMFn func(rows []models.Message) []Message,
) {
	e.loop.SetConversationMemory(store, windowFn, toLLMFn)
}

// ConversationStore returns the unified conversation store wired into the loop, or
// nil if conversation memory was never wired (legacy single-turn mode). Used by the
// advisor read path to source history from the unified store (ADR 0016, task step 6a).
func (e *Engine) ConversationStore() *ConversationStore {
	return e.loop.convStore
}

// SetCompactor wires Phase 2 full compaction into the underlying loop (ADR 0016
// §六). Optional and independent of SetConversationMemory; when unset the loop runs
// pure Phase 1 windowing with no behavior change. The closures are supplied by the
// API wiring layer over the pkg/agent/contextmanager subpackage to avoid an import
// cycle.
func (e *Engine) SetCompactor(
	afterBoundaryFn func(history []Message) []Message,
	compactFn func(ctx context.Context, history []Message) (boundary Message, recent []Message, ok bool, err error),
	boundaryReplayFn func(history []Message) []Message,
	maxFailures int,
) {
	e.loop.SetCompactor(afterBoundaryFn, compactFn, boundaryReplayFn, maxFailures)
}

// SummarizeHistory delegates to the loop's LLM-backed summarizer (Phase 2). It is
// the default Summarizer the router wires into the contextmanager.Compactor.
func (e *Engine) SummarizeHistory(ctx context.Context, history []Message, systemPrompt string) (string, error) {
	return e.loop.SummarizeHistory(ctx, history, systemPrompt)
}

// Loop returns the AgentLoop for direct access if needed.
// TokenStats returns the current session's token usage breakdown.
func (e *Engine) TokenStats() map[string]any {
	tracker := e.loop.tokenTracker
	totalIn, totalOut := tracker.TotalTokens()
	byProvider := tracker.ByProvider()

	providerStats := make(map[string]any, len(byProvider))
	for name, stats := range byProvider {
		providerStats[name] = stats
	}

	return map[string]any{
		"total_input":  totalIn,
		"total_output": totalOut,
		"by_provider":  providerStats,
	}
}

func (e *Engine) Loop() *AgentLoop {
	return e.loop
}

// SubscribeSession returns a channel that receives real-time events for a session.
// Caller must call UnsubscribeSession when done.
func (e *Engine) SubscribeSession(sessionID uuid.UUID) chan Event {
	return e.events.Subscribe(sessionID)
}

// UnsubscribeSession removes a subscriber.
func (e *Engine) UnsubscribeSession(sessionID uuid.UUID, ch chan Event) {
	e.events.Unsubscribe(sessionID, ch)
}

// ListSessions returns recent sessions for a project.
func (e *Engine) ListSessions(projectID uuid.UUID, limit int) ([]SessionResult, error) {
	sessions, err := e.store.ListSessions(projectID, limit)
	if err != nil {
		return nil, err
	}
	results := make([]SessionResult, len(sessions))
	for i, s := range sessions {
		results[i] = sessionToResult(s)
	}
	return results, nil
}

// ListActiveSessions returns all pending/running sessions for a user across all projects.
func (e *Engine) ListActiveSessions(userID uuid.UUID) ([]SessionResult, error) {
	sessions, err := e.store.ListActiveSessions(userID)
	if err != nil {
		return nil, err
	}
	results := make([]SessionResult, len(sessions))
	for i, s := range sessions {
		results[i] = sessionToResult(s)
	}
	return results, nil
}

// RunSkill starts a skill-driven session and runs it asynchronously. It is the
// unified entry point for every skill: strategy-mode skills run a fixed
// multi-step pipeline, freeform-mode skills run the autonomous agent loop with
// the skill's prompt as the system role and its allowed_tools as the filter.
func (e *Engine) RunSkill(ctx context.Context, projectID, userID uuid.UUID, skill *models.Skill, inputJSON string, options map[string]string) (uuid.UUID, error) {
	pid := projectID // copy for pointer
	strat, err := SkillToStrategy(skill)
	if err != nil {
		return uuid.Nil, fmt.Errorf("parse skill: %w", err)
	}

	var sourceJobID *uuid.UUID
	outputLanguage := ""
	if parsed := parseInputJSON(inputJSON); parsed != nil {
		if sjid, ok := parsed["source_job_id"].(string); ok {
			if id, err := uuid.Parse(sjid); err == nil {
				sourceJobID = &id
			}
		}
		if lang, ok := parsed["output_language"].(string); ok {
			outputLanguage = lang
		}
	}

	session, err := e.store.CreateCardSession(&pid, userID, skill, inputJSON, sourceJobID, outputLanguage)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create skill session: %w", err)
	}

	allowedTools := ParseAllowedTools(skill)

	switch skill.ExecutionMode {
	case models.SkillModeFreeform:
		goal := ""
		if parsed := parseInputJSON(inputJSON); parsed != nil {
			if g, ok := parsed["goal"].(string); ok {
				goal = g
			}
		}
		// Inject the skill's role prompt so the freeform loop adopts it as the
		// system prompt (parity with the former SkillDefinition path).
		if options == nil {
			options = map[string]string{}
		}
		options["skill_mode"] = "true"
		options["skill_slug"] = skill.Slug
		if skill.Prompt != "" {
			options["skill_prompt"] = skill.Prompt
		}
		go e.executeFreeFormFiltered(context.Background(), session.ID, projectID.String(), goal, options, allowedTools)
	default:
		// Strategy mode: run the fixed pipeline with accumulated context.
		go e.executeCardStrategy(context.Background(), session.ID, projectID.String(), strat, skill, inputJSON, options)
	}

	return session.ID, nil
}

// RunSkillGlobal starts a skill session that is not bound to a single code
// project. It is used by document-facing workflows such as Workbench Doc where
// a plan may have zero, one or many source projects.
func (e *Engine) RunSkillGlobal(ctx context.Context, userID uuid.UUID, skill *models.Skill, inputJSON string, options map[string]string) (uuid.UUID, error) {
	strat, err := SkillToStrategy(skill)
	if err != nil {
		return uuid.Nil, fmt.Errorf("parse skill: %w", err)
	}

	var sourceJobID *uuid.UUID
	outputLanguage := ""
	if parsed := parseInputJSON(inputJSON); parsed != nil {
		if sjid, ok := parsed["source_job_id"].(string); ok {
			if id, err := uuid.Parse(sjid); err == nil {
				sourceJobID = &id
			}
		}
		if lang, ok := parsed["output_language"].(string); ok {
			outputLanguage = lang
		}
	}

	session, err := e.store.CreateCardSession(nil, userID, skill, inputJSON, sourceJobID, outputLanguage)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create skill session: %w", err)
	}

	allowedTools := ParseAllowedTools(skill)

	switch skill.ExecutionMode {
	case models.SkillModeFreeform:
		goal := ""
		if parsed := parseInputJSON(inputJSON); parsed != nil {
			if g, ok := parsed["goal"].(string); ok {
				goal = g
			}
		}
		if options == nil {
			options = map[string]string{}
		}
		options["skill_mode"] = "true"
		options["skill_slug"] = skill.Slug
		if skill.Prompt != "" {
			options["skill_prompt"] = skill.Prompt
		}
		go e.executeFreeFormFiltered(context.Background(), session.ID, "", goal, options, allowedTools)
	default:
		go e.executeCardStrategy(context.Background(), session.ID, "", strat, skill, inputJSON, options)
	}

	return session.ID, nil
}

// ListSkills returns all available card decks.
func (e *Engine) ListSkills() ([]models.Skill, error) {
	return e.store.ListSkills()
}

// ListSkillsFiltered returns active skills matching the given filter
// (used by the / command context filtering — ADR 0015 §七 / 03 §A.4).
func (e *Engine) ListSkillsFiltered(f SkillFilter) ([]models.Skill, error) {
	return e.store.ListSkillsFiltered(f)
}

// GetSkill returns a card deck by slug.
func (e *Engine) GetSkill(slug string) (*models.Skill, error) {
	return e.store.GetSkillBySlug(slug)
}

// GetSkillByID returns a card deck by ID.
func (e *Engine) GetSkillByID(id uuid.UUID) (*models.Skill, error) {
	return e.store.GetSkillByID(id)
}

// CreateSkill creates a new card deck.
func (e *Engine) CreateSkill(deck *models.Skill) error {
	return e.store.CreateSkill(deck)
}

// UpdateSkill updates a card deck.
func (e *Engine) UpdateSkill(id uuid.UUID, updates map[string]any) error {
	return e.store.UpdateSkill(id, updates)
}

// DeleteSkill archives a card deck.
func (e *Engine) DeleteSkill(id uuid.UUID) error {
	return e.store.DeleteSkill(id)
}

// CopySkill copies a card deck. projectID, when non-nil, binds the copy to a
// code project (codeset).
func (e *Engine) CopySkill(id uuid.UUID, name, slug string, ownerID uuid.UUID, projectID *uuid.UUID) (*models.Skill, error) {
	return e.store.CopySkill(id, name, slug, ownerID, projectID)
}

// ListTools returns all available tools from the executor.
func (e *Engine) ListTools() []ToolInfo {
	return e.executor.ListToolInfos()
}

// ListMemories returns all memory entries for a project.
func (e *Engine) ListMemories(projectID string) ([]MemoryEntry, error) {
	if e.memoryStore == nil {
		return nil, fmt.Errorf("memory store not enabled")
	}
	return e.memoryStore.List(projectID)
}

// CreateMemory saves a new memory entry.
func (e *Engine) CreateMemory(entry MemoryEntry) error {
	if e.memoryStore == nil {
		return fmt.Errorf("memory store not enabled")
	}
	return e.memoryStore.Save(entry)
}

// DeleteMemory removes a memory entry by ID.
func (e *Engine) DeleteMemory(id string) error {
	if e.memoryStore == nil {
		return fmt.Errorf("memory store not enabled")
	}
	return e.memoryStore.Delete(id)
}

// SearchMemories searches for relevant memories.
func (e *Engine) SearchMemories(projectID, query string, limit int) ([]MemoryEntry, error) {
	if e.memoryStore == nil {
		return nil, fmt.Errorf("memory store not enabled")
	}
	return e.memoryStore.Search(projectID, query, limit)
}

// ListAllMemories returns memories across all projects.
func (e *Engine) ListAllMemories() ([]MemoryEntry, error) {
	if e.memoryStore == nil {
		return nil, fmt.Errorf("memory store not enabled")
	}
	return e.memoryStore.ListAll()
}

// AgentConfig returns the current agent configuration.
func (e *Engine) AgentConfig() config.AgentConfig {
	return e.cfg
}

// FeatureFlags returns the current feature flags.
func (e *Engine) GetFeatureFlags() map[string]any {
	if e.featureFlags == nil {
		return nil
	}
	return e.featureFlags.All()
}

// SetFeatureFlag updates a single feature flag at runtime.
func (e *Engine) SetFeatureFlag(key string, value any) {
	if e.featureFlags != nil {
		e.featureFlags.Set(key, value)
	}
}

// ListToolMetas returns detailed tool metadata including category and capability flags.
func (e *Engine) ListToolMetas() []ToolMeta {
	if e.loop == nil || e.loop.registry == nil {
		return nil
	}
	tools := e.loop.registry.List()
	metas := make([]ToolMeta, 0, len(tools))
	for _, t := range tools {
		metas = append(metas, ToolToMeta(t))
	}
	return metas
}

// GetStrategy resolves a strategy-mode skill by slug and returns its runtime
// Strategy form. Builtin strategies now live in the unified `skills` table.
func (e *Engine) GetStrategy(name string) (*Strategy, error) {
	skill, err := e.store.GetSkillBySlug(name)
	if err != nil {
		return nil, fmt.Errorf("unknown skill: %s", name)
	}
	return SkillToStrategy(skill)
}

// SessionToDeck extracts a completed session's tool chain into a new card deck.
func (e *Engine) SessionToDeck(sessionID uuid.UUID, name, slug string, description string, ownerID uuid.UUID) (*models.Skill, error) {
	session, err := e.store.GetSession(sessionID)
	if err != nil {
		return nil, fmt.Errorf("load session: %w", err)
	}
	if session.Status != models.AgentStatusSuccess {
		return nil, fmt.Errorf("can only save successful sessions as card decks (status: %s)", session.Status)
	}

	steps, err := e.store.GetSteps(sessionID)
	if err != nil {
		return nil, fmt.Errorf("load steps: %w", err)
	}

	// Extract tool call steps
	var strategySteps []StrategyStep
	toolSet := make(map[string]bool)
	for _, step := range steps {
		if step.StepType != "act" || step.Status != "success" || step.ToolName == "" {
			continue
		}
		// Re-templatize: replace actual UUIDs with placeholders
		pidStr := ""
		if session.ProjectID != nil {
			pidStr = session.ProjectID.String()
		}
		argsTemplate := retemplatize(step.ToolInput, pidStr, sessionID.String())
		strategySteps = append(strategySteps, StrategyStep{
			ToolName:     step.ToolName,
			Description:  step.Reasoning,
			ArgsTemplate: argsTemplate,
		})
		toolSet[step.ToolName] = true
	}

	if len(strategySteps) == 0 {
		return nil, fmt.Errorf("no successful tool steps found in session")
	}

	// Build allowed tools list
	allowedTools := make([]string, 0, len(toolSet))
	for tool := range toolSet {
		allowedTools = append(allowedTools, tool)
	}

	stepsJSON, _ := json.Marshal(strategySteps)
	toolsJSON, _ := json.Marshal(allowedTools)

	if description == "" {
		description = fmt.Sprintf("Extracted from session %s", sessionID.String()[:8])
	}

	deck := &models.Skill{
		Name:          name,
		Slug:          slug,
		Description:   description,
		Category:      models.SkillCategoryCustom,
		ExecutionMode: models.SkillModeStrategy,
		AllowedTools:  string(toolsJSON),
		Steps:         string(stepsJSON),
		Prompt:        session.Result, // Use the session's synthesis result as prompt hint
		OutputFormat:  session.OutputFormat,
		Visibility:    models.SkillVisibilityPrivate,
		OwnerID:       &ownerID,
		Status:        models.SkillStatusActive,
	}

	if err := e.store.CreateSkill(deck); err != nil {
		return nil, err
	}
	return deck, nil
}

// retemplatize replaces actual UUIDs in tool args with template placeholders.
func retemplatize(argsJSON, projectID, sessionID string) string {
	result := argsJSON
	if projectID != "" {
		result = strings.ReplaceAll(result, projectID, "{{project_id}}")
	}
	if sessionID != "" {
		result = strings.ReplaceAll(result, sessionID, "{{session_id}}")
	}
	return result
}

// RunAnalyze starts a strategy-based analysis session by skill slug and runs
// it asynchronously. The skill is resolved from the unified `skills` table.
func (e *Engine) RunAnalyze(ctx context.Context, projectID, userID uuid.UUID, strategy string, options map[string]string) (uuid.UUID, error) {
	skill, err := e.store.GetSkillBySlug(strategy)
	if err != nil {
		return uuid.Nil, fmt.Errorf("unknown skill: %s", strategy)
	}
	inputJSON := marshalJSON(map[string]any{
		"strategy": strategy,
		"options":  options,
	})
	return e.RunSkill(ctx, projectID, userID, skill, inputJSON, options)
}

// RunAsk starts a free-form question session and runs it asynchronously.
// Single-turn: no conversation id (uuid.Nil) → loop memory gated off.
func (e *Engine) RunAsk(ctx context.Context, projectID, userID uuid.UUID, query string, options map[string]string) (uuid.UUID, error) {
	return e.RunAskWithContext(ctx, projectID, userID, query, nil, nil, uuid.Nil, options)
}

// RunAskWithContext is RunAsk plus the shared Composer's structured `@` references
// and `/` command (ADR 0015 §四 / §八). References are owner-scoped + hydrated by
// kind (codeset → handle only; small resources → inline within budget) and the
// command's skill prompt is mixed into this turn (arm-the-turn). Both are folded
// into the user query before the free-form loop runs, so the loop / prompt builder
// stay untouched. refs/command may be nil (RunAsk delegates here with nil → no change).
//
// conversationID must be a REAL per-thread id (the frontend client-mints a
// crypto.randomUUID() and reuses it across an Ask thread, mirroring Draw). A real
// UUID → cross-turn memory turns on via the loop's beginConversationMemory gating;
// uuid.Nil → single-turn (memory gated off), never a scope sentinel — that would
// collapse a project's every ask into one thread.
func (e *Engine) RunAskWithContext(ctx context.Context, projectID, userID uuid.UUID, query string, refs []Reference, command *CommandInvocation, conversationID uuid.UUID, options map[string]string) (uuid.UUID, error) {
	// Fold structured @ references + / command skill prompt into the turn query.
	// store.DB() is nil-safe (composeAskQuery returns query unchanged when nil).
	if e.store != nil {
		query = composeAskQuery(e.store.DB(), userID, query, refs, command)
	}

	// Conversation memory scope (ADR 0016 §五): Ask is the "ask" surface, pinned to
	// the project entity, scoped to the user. conversation_id (when a real UUID,
	// client-minted like Draw) keys the per-thread memory; absent → loop stays
	// single-turn (zero regression, old callers / old frontend unaffected).
	if options == nil {
		options = make(map[string]string)
	}
	options["surface"] = "ask"
	options["user_id"] = userID.String()
	if projectID != uuid.Nil {
		options["entity_id"] = projectID.String()
	}
	if conversationID != uuid.Nil {
		options["conversation_id"] = conversationID.String()
	}

	pid := projectID // copy for pointer
	inputJSON := marshalJSON(map[string]any{
		"query":   query,
		"options": options,
	})

	session, err := e.store.CreateSession(&pid, userID, "ask", "free", inputJSON)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create session: %w", err)
	}

	go e.executeFreeForm(context.Background(), session.ID, projectID.String(), query, options)

	return session.ID, nil
}

// QAGraphToolNames is the tool whitelist injected for the QA surface (ADR 0016
// §四 按表面注入 tool 集). It scopes the unified registry down to the graph-query
// + source-read primitives — the exact "查图谱" capability — so the QA surface's
// ReAct loop sees the same tools the bespoke rag.AgentQAPipeline used, no more.
// Generation / draw / platform tools are intentionally excluded.
var QAGraphToolNames = []string{
	"list_packages",
	"list_package_contents",
	"get_entity_detail",
	"get_file_declarations",
	"get_transitive_deps",
	"detect_circular_deps",
	"get_callers",
	"get_callees",
	"get_call_path",
	"get_call_hotspots",
	"analyze_impact",
	"get_implementations",
	"get_interfaces_of",
	"get_field_access",
	"detect_write_conflicts",
	"get_complexity_report",
	"detect_dead_code",
	"get_coupling_report",
	"get_goroutine_launches",
	"search_entities",
	"get_source_code",
	"execute_cypher",
	"graph_statistics",
	"find_all_paths",
	"get_file_metadata",
	"search_in_files",
	"list_files",
	// Hybrid retrieval (vector semantic + keyword + graph, RRF-fused): the legacy
	// rag path's #1 向量/语义检索 + #2 RRF 融合, surfaced as a tool so the unified QA
	// loop reaches parity-or-stronger (ADR 0016 §十 零功能损失; task QA cutover).
	"hybrid_retrieve",
}

// RunQA routes a Graph QA turn through the unified store-backed loop (ADR 0016
// §三/§四/§五/§七, task step 2). The "查图谱" capability is already a set of tools
// in the unified registry (RegisterGraphTools); this method scopes the registry
// to that subset, tags the session with the QA surface scope, and — when a real
// per-thread conversation UUID is supplied — turns on cross-turn memory via the
// loop's beginConversationMemory gating.
//
// conversationID must be a REAL per-thread id (a row in the unified conversations
// table). uuid.Nil → single-turn (memory gated off), never a scope sentinel.
func (e *Engine) RunQA(ctx context.Context, projectID, userID uuid.UUID, question string, conversationID uuid.UUID, options map[string]string) (uuid.UUID, error) {
	if options == nil {
		options = make(map[string]string)
	}
	// Surface scope (ADR 0016 §五): QA is the "qa" surface, pinned to the project
	// entity, scoped to the user. conversation_id (when a real UUID) keys the
	// per-thread memory; absent → loop stays single-turn (zero regression).
	options["surface"] = "qa"
	options["user_id"] = userID.String()
	if projectID != uuid.Nil {
		options["entity_id"] = projectID.String()
	}
	if conversationID != uuid.Nil {
		options["conversation_id"] = conversationID.String()
	}
	// Tool-set injection (ADR 0016 §四): scope the unified registry to the
	// graph-query subset via the loop's existing skill_allowed_tools filter path —
	// no new mechanism. Skip if a caller already pinned a tighter whitelist.
	if _, pinned := options["skill_allowed_tools"]; !pinned {
		options["skill_allowed_tools"] = strings.Join(QAGraphToolNames, ",")
	}
	// QA step budget (effort cap): QA is single-question answering, not long-form
	// report generation. A tighter ceiling curbs the tool-call fan-out (live: 44
	// calls) without truncating real answers (列包 1-2 步 / 查调用 2-4 步 / 解释模块
	// 3-6 步 << 12). effectiveMaxSteps only ever LOWERS the global cap, so this never
	// raises a budget above AGENT_MAX_STEPS. Skip if a caller pinned an explicit budget.
	if _, pinned := options["max_steps"]; !pinned {
		options["max_steps"] = "12"
	}

	pid := projectID // copy for pointer
	inputJSON := marshalJSON(map[string]any{
		"query":   question,
		"options": options,
	})

	session, err := e.store.CreateSession(&pid, userID, "qa", "free", inputJSON)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create qa session: %w", err)
	}

	go e.executeFreeForm(context.Background(), session.ID, projectID.String(), question, options)

	return session.ID, nil
}

// RunAdvisorChat starts a global advisor chat session (no project binding).
func (e *Engine) RunAdvisorChat(ctx context.Context, userID uuid.UUID, query string, options map[string]string) (uuid.UUID, error) {
	return e.RunAdvisorChatWithContext(ctx, userID, query, nil, nil, options)
}

// RunAdvisorChatWithContext is RunAdvisorChat plus the shared Composer's structured
// `@` references and `/` command (ADR 0015 §三-bis / §四 / §八，切片 3 Cody). It
// reuses the exact same owner-scoped, per-kind hydration as RunAskWithContext
// (composeAskQuery → references.go) so Cody's resolver does not duplicate code-agent's.
// refs/command may be nil (RunAdvisorChat delegates here with nil → no change).
func (e *Engine) RunAdvisorChatWithContext(ctx context.Context, userID uuid.UUID, query string, refs []Reference, command *CommandInvocation, options map[string]string) (uuid.UUID, error) {
	// Inject advisor mode marker so the loop uses the advisor prompt
	if options == nil {
		options = make(map[string]string)
	}
	options["advisor_mode"] = "true"

	// Conversation memory scope (ADR 0016 §五, task step 0c): Cody is the
	// "cody" surface with no entity. user_id lets the loop resolve / persist the
	// conversation. The public (anonymous) path passes public_advisor_mode and
	// never sets conversation_id, so it stays single-turn (gated off).
	if _, isPublic := options["public_advisor_mode"]; !isPublic {
		options["surface"] = "cody"
		options["user_id"] = userID.String()
	}

	// Fold structured @ references + / command skill prompt into the turn query
	// (arm-the-turn). store.DB() is nil-safe (composeAskQuery returns query unchanged).
	if e.store != nil {
		query = composeAskQuery(e.store.DB(), userID, query, refs, command)
	}

	inputJSON := marshalJSON(map[string]any{
		"query":   query,
		"options": options,
	})

	session, err := e.store.CreateSession(nil, userID, "advisor", "free", inputJSON)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create session: %w", err)
	}

	go e.executeFreeForm(context.Background(), session.ID, "", query, options)

	return session.ID, nil
}

// DrawChatParams carries the per-turn inputs for the unified Draw surface
// (ADR 0016 Step 1). It mirrors the legacy drawchat.Request fields the loop
// needs, without coupling pkg/agent to the drawchat package.
type DrawChatParams struct {
	UserID         uuid.UUID
	DiagramID      *uuid.UUID // entity scope; nil → no entity
	ConversationID *uuid.UUID // per-thread identity; must be a real UUID or nil (single-turn)
	Engine         string
	Query          string   // user message, already @-resolved/composed by the caller
	SystemPrompt   string   // draw domain system prompt (engine cheatsheet + paradigm + command)
	AllowedTools   []string // drawtools whitelist (DrawAgent skill allowed_tools)
}

// RunDrawChat routes the Draw surface's AI chat into the unified store-backed
// loop (ADR 0016 §三/四/五/七 Step 1). The diagram-drawing primitives are tools
// (generate_diagram_source / modify_diagram_source / …); the loop runs ReAct
// over the drawtools whitelist and, when ConversationID is a real UUID, gains
// cross-turn memory via Step 0's conversation store (no separate plumbing).
//
// It is additive: the legacy single-shot drawchat path stays untouched. The
// caller (drawchat.Service) subscribes to the session's events and translates
// the unified event vocabulary into the Draw SSE vocabulary.
func (e *Engine) RunDrawChat(ctx context.Context, p DrawChatParams, options map[string]string) (uuid.UUID, error) {
	if options == nil {
		options = map[string]string{}
	}
	// Surface identity + scope (ADR 0016 §五): draw surface, diagram entity,
	// per-thread conversation id, owning user. The loop gates memory on a real
	// UUID conversation_id + user_id; a missing/invalid id → single-turn (no
	// regression).
	options["surface"] = "draw"
	options["user_id"] = p.UserID.String()
	if p.DiagramID != nil {
		options["entity_id"] = p.DiagramID.String()
	}
	if p.ConversationID != nil {
		options["conversation_id"] = p.ConversationID.String()
	}
	// Adopt the draw domain prompt as the turn's system prompt and use the skill
	// prompt builder (mirrors RunSkill freeform).
	options["skill_mode"] = "true"
	options["skill_slug"] = "draw_agent"
	if p.SystemPrompt != "" {
		options["skill_prompt"] = p.SystemPrompt
	}
	// skill_allowed_tools filters the loop's tool registry to the drawtools
	// whitelist. We MUST route through executeFreeForm (→ loop.RunFreeForm, the
	// store-backed streaming loop that carries conversation memory) rather than
	// executeFreeFormFiltered (the legacy planner path, which has NO memory). The
	// loop reads skill_allowed_tools to filter the registry it sends to the LLM.
	if len(p.AllowedTools) > 0 {
		options["skill_allowed_tools"] = strings.Join(p.AllowedTools, ",")
	}

	inputJSON := marshalJSON(map[string]any{
		"query":   p.Query,
		"engine":  p.Engine,
		"options": options,
	})

	session, err := e.store.CreateSession(nil, p.UserID, "draw", "free", inputJSON)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create draw session: %w", err)
	}

	go e.executeFreeForm(context.Background(), session.ID, "", p.Query, options)

	return session.ID, nil
}

// CancelSession cancels a running or pending session.
func (e *Engine) CancelSession(sessionID uuid.UUID) error {
	return e.store.SetCancelled(sessionID)
}

// GetSession returns a session by ID.
func (e *Engine) GetSession(sessionID uuid.UUID) (*SessionResult, error) {
	s, err := e.store.GetSession(sessionID)
	if err != nil {
		return nil, err
	}
	result := sessionToResult(*s)
	return &result, nil
}

// GetSteps returns all steps for a session.
func (e *Engine) GetSteps(sessionID uuid.UUID) ([]StepResult, error) {
	steps, err := e.store.GetSteps(sessionID)
	if err != nil {
		return nil, err
	}
	results := make([]StepResult, len(steps))
	for i, s := range steps {
		results[i] = StepResult{
			StepNumber:       s.StepNumber,
			StepType:         s.StepType,
			ToolName:         s.ToolName,
			ToolInput:        s.ToolInput,
			ToolOutput:       s.ToolOutput,
			Reasoning:        s.Reasoning,
			DurationMs:       s.DurationMs,
			PromptTokens:     s.PromptTokens,
			CompletionTokens: s.CompletionTokens,
			Status:           s.Status,
		}
	}
	return results, nil
}

// recordSessionMetrics emits Prometheus metrics when a session finishes.
// It should be called via defer at the start of each execution method.
func (e *Engine) recordSessionMetrics(sessionStart time.Time, strategy, taskType string, started *bool, finalStatus *string) {
	if !*started {
		return
	}
	metrics.AgentSessionsInProgress.Dec()
	status := *finalStatus
	metrics.AgentSessionsTotal.WithLabelValues(status, strategy, taskType).Inc()
	metrics.AgentSessionDuration.WithLabelValues(strategy, taskType).Observe(time.Since(sessionStart).Seconds())
}

// executeFreeForm runs a free-form ReAct loop.
func (e *Engine) executeFreeForm(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string) {
	ctx, cancel := context.WithTimeout(ctx, e.cfg.MaxTimeout)
	defer cancel()
	sessionStart := time.Now()
	started := false
	finalStatus := "failed"
	defer e.recordSessionMetrics(sessionStart, "free", "ask", &started, &finalStatus)

	// Recover from panics to prevent sessions stuck at "running" forever.
	defer func() {
		if r := recover(); r != nil {
			slog.Error("agent: panic in executeFreeForm", "session_id", sessionID, "panic", r)
			_ = e.store.SetFailed(sessionID, fmt.Sprintf("internal error (panic): %v", r), 0)
			e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: fmt.Sprintf("internal error: %v", r)}})
		}
	}()

	if err := e.store.SetRunning(sessionID); err != nil {
		slog.Error("agent: failed to set session running", "session_id", sessionID, "error", err)
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("failed to start: %v", err), 0)
		return
	}
	started = true
	metrics.AgentSessionsInProgress.Inc()

	// Delegate to the unified AgentLoop which handles:
	// - Native tool_use mode (when LLM supports ChatCompletionProvider)
	// - Streaming mode (when LLM supports StreamingChatCompletionProvider)
	// - Planner fallback mode (legacy)
	// All P0-P3 enhancements (context window management, tool result budget,
	// system prompt builder, concurrent execution, etc.) are in the loop.
	e.loop.RunFreeForm(ctx, sessionID, projectID, query, options)

	// Check final status for metrics
	if sess, err := e.store.GetSession(sessionID); err == nil {
		finalStatus = string(sess.Status)
	}
}

// executeToolStep runs a single tool and records the step.
// executeToolStep runs a single tool with the default executor.
func (e *Engine) executeToolStep(ctx context.Context, sessionID uuid.UUID, stepNum int, toolName, argsJSON, reasoning string) stepRecord {
	return e.doExecuteToolStep(ctx, sessionID, stepNum, toolName, argsJSON, reasoning, e.executor)
}

// executeCardStrategy runs a card deck strategy with accumulated step context and template variable expansion.
func (e *Engine) executeCardStrategy(ctx context.Context, sessionID uuid.UUID, projectID string, strat *Strategy, deck *models.Skill, inputJSON string, options map[string]string) {
	ctx, cancel := context.WithTimeout(ctx, e.cfg.MaxTimeout)
	defer cancel()
	sessionStart := time.Now()
	started := false
	finalStatus := "failed"
	defer e.recordSessionMetrics(sessionStart, deck.Slug, "card", &started, &finalStatus)
	defer func() {
		if deck != nil && deck.Slug == projectProfileCardSkillSlug && finalStatus != "success" {
			markCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if err := e.markProjectProfileCardFailed(markCtx, sessionID, projectID); err != nil {
				slog.Error("agent: failed to mark profile card failed", "session_id", sessionID, "error", err)
			}
		}
	}()

	defer func() {
		if r := recover(); r != nil {
			slog.Error("agent: panic in executeCardStrategy", "session_id", sessionID, "panic", r)
			_ = e.store.SetFailed(sessionID, fmt.Sprintf("internal error (panic): %v", r), 0)
			e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: fmt.Sprintf("internal error: %v", r)}})
		}
	}()

	if err := e.store.SetRunning(sessionID); err != nil {
		slog.Error("agent: failed to set session running", "session_id", sessionID, "error", err)
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("failed to start: %v", err), 0)
		return
	}
	started = true
	if deck != nil && deck.Slug == projectProfileCardSkillSlug {
		e.markProjectProfileCardPhase(ctx, sessionID, models.SpaceProfilePhaseTools)
	}
	metrics.AgentSessionsInProgress.Inc()

	// Build template variable context from session input and card deck
	vars := map[string]string{
		"project_id": projectID,
		"session_id": sessionID.String(),
	}

	// Parse input JSON for additional variables
	if parsed := parseInputJSON(inputJSON); parsed != nil {
		for _, key := range []string{"goal", "output_language", "source_job_id", "parent_artifact_id"} {
			if v, ok := parsed[key].(string); ok && v != "" {
				vars[key] = v
			}
		}
	}

	// task 202605191058: paper card runtime variables.
	// diagram_set_id / diagram_set_version_id come from options (caller-provided
	// at runCard time), with deck-level defaults as fallback.
	// reference_document_ids is a comma-separated string for the
	// generate_with_template tool's parseCommaSeparatedUUIDs helper.
	if v, ok := options["diagram_set_id"]; ok && v != "" {
		vars["diagram_set_id"] = v
	} else if deck.DiagramSetID != nil {
		vars["diagram_set_id"] = deck.DiagramSetID.String()
	}
	if v, ok := options["diagram_set_version_id"]; ok && v != "" {
		vars["diagram_set_version_id"] = v
	} else if deck.DiagramSetVersionID != nil {
		vars["diagram_set_version_id"] = deck.DiagramSetVersionID.String()
	}
	if v, ok := options["reference_document_ids"]; ok {
		vars["reference_document_ids"] = v
	} else {
		// Always set to empty string so {{reference_document_ids}} placeholder
		// resolves cleanly when no documents are attached.
		vars["reference_document_ids"] = ""
	}

	// Default output language
	if _, ok := vars["output_language"]; !ok {
		vars["output_language"] = "zh"
	}

	var history []stepRecord
	stepNum := 0

	for _, planned := range strat.Steps {
		if ctx.Err() != nil {
			_ = e.store.SetFailed(sessionID, fmt.Sprintf("timed out after %d steps", stepNum), stepNum)
			e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
			return
		}

		stepNum++
		if cancelled, _ := e.store.IsCancelled(sessionID); cancelled {
			_ = e.store.SetFailed(sessionID, "cancelled by user", stepNum-1)
			return
		}

		// Expand template variables in args
		args := expandTemplateVars(planned.ArgsTemplate, vars)

		record := e.executeToolStep(ctx, sessionID, stepNum, planned.ToolName, args, planned.Description)
		history = append(history, record)
		if deck != nil && deck.Slug == projectProfileCardSkillSlug {
			e.markProjectProfileCardPhase(ctx, sessionID, models.SpaceProfilePhaseTools)
		}

		// Accumulate step output for next steps (keyed by tool name)
		if record.Status == "success" && record.Output != "" {
			vars["step."+planned.ToolName] = record.Output
		}
	}

	// Handle output based on format
	session, _ := e.store.GetSession(sessionID)
	outputFormat := models.SkillOutputReport
	if session != nil {
		outputFormat = session.OutputFormat
	}

	if outputFormat == models.SkillOutputArtifact {
		// For artifact output, the persist_artifact step already created the artifact.
		// Just mark success without synthesis.
		finalStatus = "success"
		if err := e.store.SetSuccess(sessionID, "", stepNum); err != nil {
			slog.Error("agent: failed to save success", "session_id", sessionID, "error", err)
		}
		e.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success"}})
		return
	}

	// For report output, synthesize as usual
	if ctx.Err() != nil {
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("timed out before synthesis after %d steps", stepNum), stepNum)
		e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
		return
	}

	if deck != nil && deck.Slug == projectProfileCardSkillSlug {
		e.markProjectProfileCardPhase(ctx, sessionID, models.SpaceProfilePhaseSynthesizing)
	}
	outputLanguage := vars["output_language"]
	report, err := e.synthesizer.Synthesize(ctx, strat.Description, history, strat.Prompt, SynthesizeOptions{OutputLanguage: outputLanguage})
	if err != nil {
		slog.Error("agent: synthesis failed", "session_id", sessionID, "error", err)
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("synthesis failed: %v", err), stepNum)
		e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
		return
	}

	if deck != nil && deck.Slug == projectProfileCardSkillSlug {
		report = sanitizeProjectProfileCardMarkdown(report)
		if err := validateProjectProfileCardMarkdown(report, outputLanguage); err != nil {
			retryPrompt := buildProjectProfileCardRetryPrompt(strat.Prompt, outputLanguage, err)
			report, err = e.synthesizer.Synthesize(ctx, strat.Description, history, retryPrompt, SynthesizeOptions{OutputLanguage: outputLanguage})
			if err != nil {
				slog.Error("agent: profile card synthesis retry failed", "session_id", sessionID, "error", err)
				_ = e.store.SetFailed(sessionID, fmt.Sprintf("profile-card synthesis retry failed: %v", err), stepNum)
				e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
				return
			}
			report = sanitizeProjectProfileCardMarkdown(report)
			if err := validateProjectProfileCardMarkdown(report, outputLanguage); err != nil {
				slog.Error("agent: profile card validation failed", "session_id", sessionID, "error", err)
				_ = e.store.SetFailed(sessionID, fmt.Sprintf("profile-card validation failed: %v", err), stepNum)
				e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
				return
			}
		}
		e.markProjectProfileCardPhase(ctx, sessionID, models.SpaceProfilePhasePersisting)
		persistBase := context.WithoutCancel(ctx)
		persistCtx, persistCancel := context.WithTimeout(persistBase, 15*time.Second)
		defer persistCancel()
		if err := e.persistProjectProfileCard(persistCtx, sessionID, projectID, report); err != nil {
			slog.Error("agent: failed to persist profile card", "session_id", sessionID, "error", err)
			_ = e.store.SetFailed(sessionID, fmt.Sprintf("profile-card persist failed: %v", err), stepNum)
			e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
			return
		}
	}
	finalStatus = "success"
	if err := e.store.SetSuccess(sessionID, report, stepNum); err != nil {
		slog.Error("agent: failed to save success", "session_id", sessionID, "error", err)
	}
	e.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
}

// executeFreeFormFiltered runs a free-form ReAct loop with tool filtering.
func (e *Engine) executeFreeFormFiltered(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string, allowedTools []string) {
	// Create a filtered executor for this session
	filteredExecutor := NewFilteredToolExecutor(e.executor, allowedTools)
	e.executeFreeFormWithExecutor(ctx, sessionID, projectID, query, options, filteredExecutor)
}

// executeFreeFormWithExecutor is like executeFreeForm but with a custom executor.
func (e *Engine) executeFreeFormWithExecutor(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string, executor ToolExecutor) {
	ctx, cancel := context.WithTimeout(ctx, e.cfg.MaxTimeout)
	defer cancel()
	sessionStart := time.Now()
	started := false
	finalStatus := "failed"
	defer e.recordSessionMetrics(sessionStart, "freeform", "card", &started, &finalStatus)

	defer func() {
		if r := recover(); r != nil {
			slog.Error("agent: panic in executeFreeForm", "session_id", sessionID, "panic", r)
			_ = e.store.SetFailed(sessionID, fmt.Sprintf("internal error (panic): %v", r), 0)
			e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: fmt.Sprintf("internal error: %v", r)}})
		}
	}()

	if err := e.store.SetRunning(sessionID); err != nil {
		slog.Error("agent: failed to set session running", "session_id", sessionID, "error", err)
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("failed to start: %v", err), 0)
		return
	}
	started = true
	metrics.AgentSessionsInProgress.Inc()

	maxSteps := e.cfg.MaxSteps
	var history []stepRecord
	availableTools := executor.ListToolInfos()
	stepNum := 0
	var totalPromptTokens, totalCompletionTokens int

	for round := 0; round < maxSteps; round++ {
		if cancelled, _ := e.store.IsCancelled(sessionID); cancelled {
			_ = e.store.SetFailed(sessionID, "cancelled by user", stepNum)
			return
		}
		if ctx.Err() != nil {
			_ = e.store.SetFailed(sessionID, "execution timed out", stepNum)
			e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
			return
		}

		// Check token budget before planning
		budgetAction := e.contextMgr.CheckBudget(totalPromptTokens, totalCompletionTokens)
		if budgetAction == BudgetCritical {
			slog.Info("agent: token budget critical, forcing synthesis", "session_id", sessionID)
			break
		}

		budgetHint := e.contextMgr.FormatBudgetHint(budgetAction, totalPromptTokens, totalCompletionTokens)

		action, err := e.planner.PlanNext(ctx, projectID, query, history, availableTools, maxSteps, PlanNextOptions{
			ContextMgr: e.contextMgr,
			BudgetHint: budgetHint,
		})
		if err != nil {
			slog.Error("agent: planner failed", "session_id", sessionID, "round", round, "error", err)
			_ = e.store.SetFailed(sessionID, fmt.Sprintf("planner failed at round %d: %v", round, err), stepNum)
			return
		}

		stepNum++
		_ = e.store.RecordStep(sessionID, models.AgentStep{
			StepNumber: stepNum,
			StepType:   "reason",
			Reasoning:  action.Reasoning,
			Status:     "success",
		})

		if action.Done {
			report, err := e.synthesizeWithEvaluation(ctx, query, history, "")
			if err != nil {
				_ = e.store.SetFailed(sessionID, fmt.Sprintf("synthesis failed: %v", err), stepNum)
				e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
				return
			}
			finalStatus = "success"
			_ = e.store.SetSuccess(sessionID, report, stepNum)
			e.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
			return
		}

		// Think step: record thinking without calling any tool, does not consume a round
		if action.Think != "" {
			stepNum++
			_ = e.store.RecordStep(sessionID, models.AgentStep{
				StepNumber: stepNum,
				StepType:   "think",
				Reasoning:  action.Think,
				Status:     "success",
			})
			e.events.emit(sessionID, Event{Type: "step_complete", Data: StepCompleteData{
				StepNumber: stepNum,
				StepType:   "think",
				Status:     "success",
				Output:     truncate(action.Think, 2000),
			}})
			history = append(history, stepRecord{
				Number:   stepNum,
				ToolName: "(think)",
				Status:   "success",
				Output:   action.Think,
			})
			round-- // Think does not count toward max rounds
			continue
		}

		// Parallel tool calls
		if len(action.Parallel) > 0 {
			records := e.executeParallelToolsWithExecutor(ctx, sessionID, &stepNum, action.Parallel, action.Reasoning, executor)
			history = append(history, records...)
			continue
		}

		// Handle search_tools meta-tool locally
		if action.ToolName == "search_tools" {
			stepNum++
			output := e.handleSearchTools(action.ToolArgs, availableTools)
			e.recordSearchToolStep(sessionID, stepNum, action, output)
			history = append(history, stepRecord{
				Number: stepNum, ToolName: "search_tools", Status: "success", Output: output,
			})
			continue
		}

		stepNum++
		argsJSON := string(action.ToolArgs)
		record := e.executeToolStepWithExecutor(ctx, sessionID, stepNum, action.ToolName, argsJSON, action.Reasoning, executor)
		history = append(history, record)
	}

	report, err := e.synthesizeWithEvaluation(ctx, query, history, "")
	if err != nil {
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("synthesis failed after max steps: %v", err), stepNum)
		e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
		return
	}
	finalStatus = "success"
	_ = e.store.SetSuccess(sessionID, report, stepNum)
	e.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
}

// executeToolStepWithExecutor delegates to doExecuteToolStep.
func (e *Engine) executeToolStepWithExecutor(ctx context.Context, sessionID uuid.UUID, stepNum int, toolName, argsJSON, reasoning string, executor ToolExecutor) stepRecord {
	return e.doExecuteToolStep(ctx, sessionID, stepNum, toolName, argsJSON, reasoning, executor)
}

// expandTemplateVars replaces {{key}} placeholders in a template string with values from vars.
func expandTemplateVars(template string, vars map[string]string) string {
	result := template
	for key, value := range vars {
		result = strings.ReplaceAll(result, "{{"+key+"}}", value)
	}
	return result
}

// parseInputJSON parses a JSON string into a map, returning nil on failure.
func parseInputJSON(inputJSON string) map[string]any {
	if strings.TrimSpace(inputJSON) == "" {
		return nil
	}
	var parsed map[string]any
	if err := json.Unmarshal([]byte(inputJSON), &parsed); err != nil {
		return nil
	}
	return parsed
}

// isTransientError returns true if the error is likely temporary and worth retrying.
// It first checks for the TransientError interface, then falls back to string matching
// for third-party errors that may not implement the interface.
func isTransientError(err error) bool {
	var te TransientError
	if errors.As(err, &te) {
		return te.IsTransient()
	}
	// Fallback: string matching for unwrapped third-party errors
	msg := err.Error()
	return strings.Contains(msg, "timeout") ||
		strings.Contains(msg, "deadline") ||
		strings.Contains(msg, "connection") ||
		strings.Contains(msg, "EOF") ||
		strings.Contains(msg, "reset by peer")
}

// executeParallelToolsWithExecutor runs multiple tools concurrently with a custom executor.
func (e *Engine) executeParallelToolsWithExecutor(ctx context.Context, sessionID uuid.UUID, stepNum *int, calls []toolCall, reasoning string, executor ToolExecutor) []stepRecord {
	maxParallel := e.cfg.MaxParallel
	if maxParallel <= 0 {
		maxParallel = 3
	}
	if len(calls) > maxParallel {
		calls = calls[:maxParallel]
	}

	type indexedResult struct {
		index  int
		record stepRecord
	}

	// Assign step numbers atomically
	var mu sync.Mutex
	records := make([]stepRecord, len(calls))
	stepNums := make([]int, len(calls))
	for i := range calls {
		*stepNum++
		stepNums[i] = *stepNum
	}

	g, gCtx := errgroup.WithContext(ctx)
	g.SetLimit(maxParallel)

	for i, call := range calls {
		i, call := i, call
		sn := stepNums[i]
		g.Go(func() error {
			record := e.doExecuteToolStep(gCtx, sessionID, sn, call.ToolName, string(call.ToolArgs), reasoning, executor)
			mu.Lock()
			records[i] = record
			mu.Unlock()
			return nil
		})
	}
	_ = g.Wait()

	return records
}

// doExecuteToolStep is the core tool execution logic shared by serial and parallel paths.
func (e *Engine) doExecuteToolStep(ctx context.Context, sessionID uuid.UUID, stepNum int, toolName, argsJSON, reasoning string, executor ToolExecutor) stepRecord {
	e.events.emit(sessionID, Event{Type: "step_start", Data: StepStartData{
		StepNumber: stepNum,
		StepType:   "act",
		ToolName:   toolName,
		Reasoning:  reasoning,
	}})

	stepCtx, stepCancel := context.WithTimeout(ctx, e.cfg.StepTimeout)
	defer stepCancel()

	start := time.Now()
	// Prefer the typed path so the QA side-panel builder receives the concrete tool
	// result (e.g. []neo4jclient.EntitySummary) rather than re-parsing the string.
	// typedResult stays nil for executors / tools without a typed consumer.
	typed, typedOK := executor.(TypedToolExecutor)
	var output string
	var typedResult any
	var err error
	if typedOK {
		typedResult, output, err = typed.ExecuteTyped(stepCtx, toolName, argsJSON)
	} else {
		output, err = executor.Execute(stepCtx, toolName, argsJSON)
	}

	if err != nil && isTransientError(err) {
		slog.Warn("agent: transient tool error, retrying once", "tool", toolName, "error", err)
		retryCtx, retryCancel := context.WithTimeout(ctx, e.cfg.StepTimeout)
		if typedOK {
			typedResult, output, err = typed.ExecuteTyped(retryCtx, toolName, argsJSON)
		} else {
			output, err = executor.Execute(retryCtx, toolName, argsJSON)
		}
		retryCancel()
	}

	duration := time.Since(start)
	metrics.AgentToolCallDuration.WithLabelValues(toolName).Observe(duration.Seconds())

	record := stepRecord{Number: stepNum, ToolName: toolName}
	step := models.AgentStep{
		StepNumber: stepNum,
		StepType:   "act",
		ToolName:   toolName,
		ToolInput:  argsJSON,
		Reasoning:  reasoning,
		DurationMs: int(duration.Milliseconds()),
	}

	if err != nil {
		record.Status = "failed"
		record.Error = err.Error()
		step.Status = "failed"
		step.ToolOutput = fmt.Sprintf(`{"error":"%s"}`, truncate(err.Error(), 500))
		metrics.AgentToolCallsTotal.WithLabelValues(toolName, "failed").Inc()
		metrics.AgentToolErrorsTotal.WithLabelValues(toolName).Inc()
	} else {
		record.Status = "success"
		record.Output = output
		step.Status = "success"
		step.ToolOutput = output
		metrics.AgentToolCallsTotal.WithLabelValues(toolName, "success").Inc()
	}

	if recordErr := e.store.RecordStep(sessionID, step); recordErr != nil {
		slog.Error("agent: failed to record step", "session_id", sessionID, "step", stepNum, "error", recordErr)
	}

	// Attach the typed result on success so in-process consumers (QA panels) can
	// type-switch on the concrete value; nil on failure or for untyped executors.
	var resultForEvent any
	if err == nil {
		resultForEvent = typedResult
	}
	e.events.emit(sessionID, Event{Type: "step_complete", Data: StepCompleteData{
		StepNumber: stepNum,
		StepType:   "act",
		ToolName:   toolName,
		Status:     record.Status,
		DurationMs: int(duration.Milliseconds()),
		Output:     truncate(record.Output, 2000),
		Result:     resultForEvent,
	}})

	return record
}

// handleSearchTools processes a search_tools meta-tool call.
func (e *Engine) handleSearchTools(argsRaw json.RawMessage, allTools []ToolInfo) string {
	var searchQuery string
	if argsRaw != nil {
		var args map[string]any
		if err := json.Unmarshal(argsRaw, &args); err == nil {
			if q, ok := args["query"].(string); ok {
				searchQuery = q
			}
		}
	}
	return e.contextMgr.SearchTools(allTools, searchQuery)
}

// recordSearchToolStep records a search_tools step in the DB and emits events.
func (e *Engine) recordSearchToolStep(sessionID uuid.UUID, stepNum int, action *plannedAction, output string) {
	_ = e.store.RecordStep(sessionID, models.AgentStep{
		StepNumber: stepNum,
		StepType:   "act",
		ToolName:   "search_tools",
		ToolInput:  string(action.ToolArgs),
		ToolOutput: output,
		Reasoning:  action.Reasoning,
		Status:     "success",
	})
	e.events.emit(sessionID, Event{Type: "step_complete", Data: StepCompleteData{
		StepNumber: stepNum,
		StepType:   "act",
		ToolName:   "search_tools",
		Status:     "success",
		Output:     truncate(output, 2000),
	}})
}

// synthesizeWithEvaluation runs synthesis with optional evaluator feedback loop.
// If the evaluator is enabled and the report quality is below threshold,
// it feeds the evaluation back into the synthesizer for up to maxRetries attempts.
func (e *Engine) synthesizeWithEvaluation(ctx context.Context, goal string, history []stepRecord, extraPrompt string) (string, error) {
	report, err := e.synthesizer.Synthesize(ctx, goal, history, extraPrompt, SynthesizeOptions{ContextMgr: e.contextMgr})
	if err != nil {
		return "", err
	}

	if e.evaluator == nil {
		return report, nil
	}

	// Collect step summaries for the evaluator to verify against
	var summaries []string
	for _, s := range history {
		if s.Status == "success" && s.Output != "" {
			summaries = append(summaries, fmt.Sprintf("[%s] %s", s.ToolName, truncate(s.Output, 200)))
		}
	}

	maxRetries := e.cfg.MaxEvalRetries
	if maxRetries <= 0 {
		maxRetries = 2
	}

	for attempt := 0; attempt < maxRetries; attempt++ {
		eval, err := e.evaluator.Evaluate(ctx, goal, report, summaries)
		if err != nil {
			slog.Warn("agent: evaluator failed, using current report", "error", err, "attempt", attempt)
			return report, nil // Don't fail on evaluator error
		}

		slog.Info("agent: evaluation result", "score", eval.Score, "attempt", attempt, "threshold", e.cfg.EvalThreshold)

		if eval.Score >= e.cfg.EvalThreshold {
			return report, nil
		}

		// Re-synthesize with evaluator feedback
		feedbackPrompt := extraPrompt + "\n\n## 评估反馈（请根据以下反馈改进报告）\n" + eval.Feedback
		report, err = e.synthesizer.Synthesize(ctx, goal, history, feedbackPrompt, SynthesizeOptions{ContextMgr: e.contextMgr})
		if err != nil {
			return "", err
		}
	}

	return report, nil
}

// RunOrchestrate starts a multi-agent orchestrated analysis.
func (e *Engine) RunOrchestrate(ctx context.Context, projectID, userID uuid.UUID, goal string, maxWorkers int) (*OrchestrateResult, error) {
	orchestrator := NewOrchestrator(e, e.planner.llm, e.planner.model)
	return orchestrator.Run(ctx, OrchestrateRequest{
		ProjectID:  projectID,
		UserID:     userID,
		Goal:       goal,
		MaxWorkers: maxWorkers,
	})
}
