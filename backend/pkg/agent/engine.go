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

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

// sessionToResult converts an AgentSession model to a SessionResult.
func sessionToResult(s models.AgentSession) SessionResult {
	r := SessionResult{
		ID:                    s.ID,
		ProjectID:             s.ProjectID,
		UserID:                s.UserID,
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
	executor     ToolExecutor
	synthesizer  *Synthesizer
	evaluator    *Evaluator
	relay        *SessionRelay
	store        *SessionStore
	cfg          config.AgentConfig
	events       *broadcaster
	contextMgr   ContextManager
	loop         *AgentLoop // Unified agent loop (native tool_use via streaming or batch)
	featureFlags *FeatureFlags
	hookMgr      *HookManager
	memoryStore  MemoryStore
	registry     *ProviderRegistry // Multi-LLM provider registry
	activeRuns   sync.Map          // session ID -> *activeSessionRun; process-local cancellation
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
// Each sub-component (AgentLoop, Synthesizer, Evaluator, SessionRelay)
// resolves its own provider from the registry via per-component bindings.
func NewEngineWithRegistry(registry *ProviderRegistry, executor ToolExecutor, store *SessionStore, cfg config.AgentConfig) *Engine {
	events := newBroadcaster()
	contextMgr := NewContextManager(cfg.TokenBudget)

	// Build tool registry from executor if it has one.
	var toolRegistry *ToolRegistry
	if registryProvider, ok := executor.(interface{ Registry() *ToolRegistry }); ok {
		toolRegistry = registryProvider.Registry()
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
	synthEntry, _ := registry.ForComponent(ComponentSynthesizer)
	relayEntry, _ := registry.ForComponent(ComponentRelay)

	loop := NewAgentLoop(loopEntry.Provider, loopEntry.Model, toolRegistry, executor, store, events, contextMgr, cfg)
	loop.featureFlags = ff
	loop.hookMgr = hookMgr
	loop.safetyClassifier = safetyClassifier
	loop.permissionStore = permissionStore
	loop.providerRegistry = registry

	e := &Engine{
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
		registry:     registry,
	}
	if cfg.EnableEvaluation {
		evalEntry, _ := registry.ForComponent(ComponentEvaluator)
		e.evaluator = NewEvaluator(evalEntry.Provider, evalEntry.Model)
	}
	return e
}

func (e *Engine) SetMemoryStore(store MemoryStore) {
	e.memoryStore = store
	if e.loop != nil {
		e.loop.memoryStore = store
	}
}

// ProviderRegistry returns the engine's provider registry.
func (e *Engine) ProviderRegistry() *ProviderRegistry {
	return e.registry
}

// SetContextManager installs the production Adapter for future agent runs.
func (e *Engine) SetContextManager(manager ContextManager) {
	if manager == nil {
		return
	}
	e.contextMgr = manager
	e.loop.SetContextManager(manager)
}

// SetConversationStore exposes the unified store to surface read adapters.
// ContextSession owns all run-side trajectory writes.
func (e *Engine) SetConversationStore(store *ConversationStore) {
	e.loop.SetConversationStore(store)
}

// ConversationStore returns the unified conversation store wired into the loop, or
// nil if conversation memory was never wired (legacy single-turn mode). Used by the
// Cody read path to source history from the unified store (ADR 0016, task step 6a).
func (e *Engine) ConversationStore() *ConversationStore {
	return e.loop.convStore
}

// UseToolMiddleware appends a middleware to the engine's registry dispatcher.
func (e *Engine) UseToolMiddleware(mw ToolMiddleware) {
	if e == nil || e.loop == nil || e.loop.dispatcher == nil || mw == nil {
		return
	}
	e.loop.dispatcher.Use(mw)
	if _, ok := mw.(*ProjectAccessMiddleware); ok {
		e.loop.blockProjectScopedFallback = true
	}
}

// SummarizeHistory delegates to the loop's LLM-backed summarizer. It is the
// Summarizer Adapter wired into the production ContextManager.
func (e *Engine) SummarizeHistory(ctx context.Context, history []Message, systemPrompt string) (string, error) {
	return e.loop.SummarizeHistory(ctx, history, systemPrompt)
}

// Loop returns the AgentLoop for direct access if needed.
// TokenStats returns process-lifetime aggregate usage for observability only.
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
	for i := range sessions {
		results[i] = sessionToResult(sessions[i])
	}
	return results, nil
}

// ListOwnedSessions returns recent sessions for a project owned by the caller.
func (e *Engine) ListOwnedSessions(projectID, userID uuid.UUID, limit int) ([]SessionResult, error) {
	sessions, err := e.store.ListSessionsByProjectAndUser(projectID, userID, limit)
	if err != nil {
		return nil, err
	}
	results := make([]SessionResult, len(sessions))
	for i := range sessions {
		results[i] = sessionToResult(sessions[i])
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
	for i := range sessions {
		results[i] = sessionToResult(sessions[i])
	}
	return results, nil
}

// RunSkill starts a skill-driven session and runs it asynchronously. It is the
// unified entry point for every skill: strategy-mode skills run a fixed
// multi-step pipeline, freeform-mode skills run the autonomous agent loop with
// the skill's prompt as the system role and its allowed_tools as the filter.
func (e *Engine) RunSkill(ctx context.Context, projectID, userID uuid.UUID, skill *models.Skill, inputJSON string, options map[string]string) (uuid.UUID, error) {
	if !CanUseSkill(userID, skill) {
		return uuid.Nil, fmt.Errorf("skill not found or not available")
	}
	pid := projectID // copy for pointer
	start, err := SkillToStrategy(skill)
	if err != nil {
		return uuid.Nil, fmt.Errorf("parse skill: %w", err)
	}

	runInput := parseSkillRunInput(inputJSON)

	session, err := e.store.CreateCardSession(&pid, userID, skill, inputJSON, runInput.SourceJobID, runInput.OutputLanguage)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create skill session: %w", err)
	}

	switch skill.ExecutionMode {
	case models.SkillModeFreeform:
		freeformOptions := prepareFreeformSkillOptions(options, skill)
		freeformOptions["user_id"] = userID.String()
		go e.executeFreeForm(context.Background(), session.ID, projectID.String(), runInput.Goal, freeformOptions)
	default:
		// Strategy mode: run the fixed pipeline with accumulated context.
		go e.executeCardStrategy(context.Background(), session.ID, projectID.String(), start, skill, inputJSON, options)
	}

	return session.ID, nil
}

// RunSkillGlobal starts a skill session that is not bound to a single code
// project. It is used by document-facing workflows such as Workbench Doc where
// a plan may have zero, one or many source projects.
func (e *Engine) RunSkillGlobal(ctx context.Context, userID uuid.UUID, skill *models.Skill, inputJSON string, options map[string]string) (uuid.UUID, error) {
	if !CanUseSkill(userID, skill) {
		return uuid.Nil, fmt.Errorf("skill not found or not available")
	}
	start, err := SkillToStrategy(skill)
	if err != nil {
		return uuid.Nil, fmt.Errorf("parse skill: %w", err)
	}

	runInput := parseSkillRunInput(inputJSON)

	session, err := e.store.CreateCardSession(nil, userID, skill, inputJSON, runInput.SourceJobID, runInput.OutputLanguage)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create skill session: %w", err)
	}

	switch skill.ExecutionMode {
	case models.SkillModeFreeform:
		freeformOptions := prepareFreeformSkillOptions(options, skill)
		freeformOptions["user_id"] = userID.String()
		go e.executeFreeForm(context.Background(), session.ID, "", runInput.Goal, freeformOptions)
	default:
		go e.executeCardStrategy(context.Background(), session.ID, "", start, skill, inputJSON, options)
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

type skillRunInput struct {
	Goal           string
	SourceJobID    *uuid.UUID
	OutputLanguage string
}

func parseSkillRunInput(inputJSON string) skillRunInput {
	var input skillRunInput
	parsed := parseInputJSON(inputJSON)
	if parsed == nil {
		return input
	}
	if goal, ok := parsed["goal"].(string); ok {
		input.Goal = goal
	}
	if lang, ok := parsed["output_language"].(string); ok {
		input.OutputLanguage = lang
	}
	if rawSourceJobID, ok := parsed["source_job_id"].(string); ok {
		if id, err := uuid.Parse(rawSourceJobID); err == nil {
			input.SourceJobID = &id
		}
	}
	return input
}

func prepareFreeformSkillOptions(options map[string]string, skill *models.Skill) map[string]string {
	prepared := make(map[string]string, len(options)+4)
	for k, v := range options {
		prepared[k] = v
	}
	prepared["skill_mode"] = "true"
	if skill == nil {
		return prepared
	}
	prepared["skill_slug"] = skill.Slug
	if skill.Prompt != "" {
		prepared["skill_prompt"] = skill.Prompt
	}
	if _, pinned := prepared["skill_allowed_tools"]; !pinned {
		if csv := skillAllowedToolsCSV(skill); csv != "" {
			prepared["skill_allowed_tools"] = csv
		}
	}
	return prepared
}

func skillAllowedToolsCSV(skill *models.Skill) string {
	allowed := ParseAllowedTools(skill)
	filtered := make([]string, 0, len(allowed))
	for _, tool := range allowed {
		tool = strings.TrimSpace(tool)
		if tool == "" {
			continue
		}
		if tool == "*" {
			return ""
		}
		filtered = append(filtered, tool)
	}
	return strings.Join(filtered, ",")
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

// UpdateSkill updates a card deck. actor must own it (owner-only; system decks immutable).
func (e *Engine) UpdateSkill(id uuid.UUID, actor uuid.UUID, updates map[string]any) error {
	return e.store.UpdateSkill(id, actor, updates)
}

// DeleteSkill archives a card deck. actor must own it (owner-only; system decks immutable).
func (e *Engine) DeleteSkill(id uuid.UUID, actor uuid.UUID) error {
	return e.store.DeleteSkill(id, actor)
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
func (e *Engine) ListMemories(ctx context.Context, ownerID uuid.UUID, projectID string) ([]MemoryEntry, error) {
	if e.memoryStore == nil {
		return nil, fmt.Errorf("memory store not enabled")
	}
	return e.memoryStore.List(ctx, ownerID, projectID)
}

// CreateMemory saves a new memory entry.
func (e *Engine) CreateMemory(ctx context.Context, ownerID uuid.UUID, entry MemoryEntry) error {
	if e.memoryStore == nil {
		return fmt.Errorf("memory store not enabled")
	}
	return e.memoryStore.Save(ctx, ownerID, entry)
}

// DeleteMemory removes a memory entry by ID.
func (e *Engine) DeleteMemory(ctx context.Context, ownerID uuid.UUID, id string) error {
	if e.memoryStore == nil {
		return fmt.Errorf("memory store not enabled")
	}
	return e.memoryStore.Delete(ctx, ownerID, id)
}

// SearchMemories searches for relevant memories.
func (e *Engine) SearchMemories(ctx context.Context, ownerID uuid.UUID, projectID, query string, limit int) ([]MemoryEntry, error) {
	if e.memoryStore == nil {
		return nil, fmt.Errorf("memory store not enabled")
	}
	return e.memoryStore.Search(ctx, ownerID, projectID, query, limit)
}

// ListAllMemories returns memories across all projects.
func (e *Engine) ListAllMemories(ctx context.Context, ownerID uuid.UUID) ([]MemoryEntry, error) {
	if e.memoryStore == nil {
		return nil, fmt.Errorf("memory store not enabled")
	}
	return e.memoryStore.ListAll(ctx, ownerID)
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
	for i := range steps {
		step := steps[i]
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
		OwnerID:       ownerID,
		Status:        models.SkillStatusActive,
	}

	if err := e.store.CreateSkill(deck); err != nil {
		return nil, err
	}
	return deck, nil
}

// truncate shortens a string to maxLen characters, appending "..." if truncated.
func truncate(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen] + "..."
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
	skill, err := e.GetVisibleSkill(userID, strategy)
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

// RunCodyChat starts a global Cody chat session (no project binding).
func (e *Engine) RunCodyChat(ctx context.Context, userID uuid.UUID, query string, options map[string]string) (uuid.UUID, error) {
	return e.RunCodyChatWithContext(ctx, userID, query, nil, nil, options)
}

// RunCodyChatWithContext is RunCodyChat plus the shared Composer's structured
// `@` references and `/` command (ADR 0015 §三-bis / §四 / §八，切片 3 Cody). It
// reuses the exact same owner-scoped, per-kind hydration as RunAskWithContext
// (composeAskQuery → references.go) so Cody's resolver does not duplicate code-agent's.
// refs/command may be nil (RunCodyChat delegates here with nil → no change).
func (e *Engine) RunCodyChatWithContext(ctx context.Context, userID uuid.UUID, query string, refs []Reference, command *CommandInvocation, options map[string]string) (uuid.UUID, error) {
	// Inject Cody mode marker so the loop uses the Cody prompt.
	if options == nil {
		options = make(map[string]string)
	}
	options["cody_mode"] = "true"

	// Conversation memory scope (ADR 0016 §五, task step 0c): Cody is the
	// "cody" surface with no entity. user_id lets the loop resolve / persist the
	// conversation. The public (anonymous) path passes public_cody_mode and
	// never sets conversation_id, so it stays single-turn (gated off).
	if _, isPublic := options["public_cody_mode"]; !isPublic {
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

	session, err := e.store.CreateSession(nil, userID, "cody", "free", inputJSON)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create session: %w", err)
	}

	go e.executeFreeForm(context.Background(), session.ID, "", query, options)

	return session.ID, nil
}

// ToolRegistry returns the engine's tool registry (used to derive the
// read-only allowlist for unattended routine runs — ADR 0017 决策五 A 档).
func (e *Engine) ToolRegistry() *ToolRegistry { return e.loop.registry }

// RunRoutineAgentic launches a headless, unattended agentic routine run
// (ADR 0017 决策五). It mirrors RunCodyChatWithContext but pins the
// conversation scope to the "routine" surface + the routine entity (so a
// routine's runs never mingle with the user's interactive Cody history), and
// restricts the loop to the caller-supplied tool allowlist — the side-effect-A
// guardrail that also makes self-replication impossible (routine-management
// tools are never in the allowlist).
//
// conversationID is unique per run (no cross-run memory; each fire is isolated).
func (e *Engine) RunRoutineAgentic(ctx context.Context, ownerID, routineID, conversationID uuid.UUID, query string, allowedTools []string, options map[string]string) (uuid.UUID, error) {
	if options == nil {
		options = make(map[string]string)
	}
	options["cody_mode"] = "true"
	options["surface"] = "routine"
	options["entity_id"] = routineID.String()
	options["user_id"] = ownerID.String()
	options["conversation_id"] = conversationID.String()
	options["trigger"] = "routine"
	// Tool allowlist is mandatory for unattended runs — empty means "deny all
	// side effects". The dispatcher supplies a read-only default when the
	// routine declares no toolset.
	options["skill_allowed_tools"] = strings.Join(allowedTools, ",")

	session, err := e.store.CreateSession(nil, ownerID, "routine", "free", marshalJSON(map[string]any{
		"query":   query,
		"options": options,
	}))
	if err != nil {
		return uuid.Nil, fmt.Errorf("create routine session: %w", err)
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
	Query          string // user message, already @-resolved/composed by the caller
	// TitleHint is the RAW user message (before grounded-query composition),
	// used to backfill the conversation head title — the composed Query carries
	// 图表类型/批注/引用 前缀，直接当标题会污染会话列表显示。
	TitleHint    string
	Images       []generationruntime.ImagePart
	SystemPrompt string   // draw domain system prompt (engine cheatsheet + paradigm + command)
	AllowedTools []string // drawtools whitelist (DrawAgent skill allowed_tools)
	// ResolvedReferences is the exact S4a snapshot exposed to the UI and prompt.
	ResolvedReferences []paradigmreference.ResolvedReference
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
	if engine := strings.ToLower(strings.TrimSpace(p.Engine)); engine != "" {
		options["engine"] = engine
	}
	if p.DiagramID != nil {
		options["entity_id"] = p.DiagramID.String()
	}
	if p.ConversationID != nil {
		options["conversation_id"] = p.ConversationID.String()
		// 标题回填（镜像 Cody 入口）：loop 的 GetOrCreateConversationByID 只建
		// 无标题头行，draw 面此前从未回填——读端点上线后列表全是空标题
		//（ST 用例 N-1 抓获）。UpsertConversationHead 仅在标题为空时写入，
		// 多轮安全；失败不阻断本轮生成。
		if title := strings.TrimSpace(p.TitleHint); title != "" && e.loop != nil && e.loop.convStore != nil {
			if err := e.loop.convStore.UpsertConversationHead(*p.ConversationID, "draw", p.DiagramID, p.UserID, codyTruncate(title, 100)); err != nil {
				slog.Warn("draw: conversation head title backfill failed", "error", err)
			}
		}
	}
	// Adopt the draw domain prompt as the turn's system prompt and use the skill
	// prompt builder (mirrors RunSkill freeform).
	options["skill_mode"] = "true"
	options["skill_slug"] = "draw_agent"
	if p.SystemPrompt != "" {
		options["skill_prompt"] = p.SystemPrompt
	}
	// skill_allowed_tools filters the loop's tool registry to the drawtools
	// whitelist. We route through executeFreeForm (→ loop.RunFreeForm, the
	// store-backed streaming loop that carries conversation memory) rather than a
	// separate filtered executor path. The loop reads skill_allowed_tools to
	// filter the registry it sends to the LLM.
	if len(p.AllowedTools) > 0 {
		options["skill_allowed_tools"] = strings.Join(p.AllowedTools, ",")
	}

	inputJSON := marshalJSON(map[string]any{
		"query":               p.Query,
		"engine":              p.Engine,
		"image_count":         len(p.Images),
		"options":             options,
		"resolved_references": p.ResolvedReferences,
	})

	session, err := e.store.CreateSession(nil, p.UserID, "draw", "free", inputJSON)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create draw session: %w", err)
	}

	go e.executeFreeFormWithImages(context.Background(), session.ID, "", p.Query, p.Images, options)

	return session.ID, nil
}

// CancelSession cancels a running or pending session.
func (e *Engine) CancelSession(sessionID uuid.UUID) error {
	if err := e.store.SetCancelled(sessionID); err != nil {
		return err
	}
	session, err := e.store.GetSession(sessionID)
	if err != nil {
		return err
	}
	if session.Status == models.AgentStatusCancelled {
		if run, ok := e.activeRuns.Load(sessionID); ok {
			run.(*activeSessionRun).cancel()
		}
	}
	emitStoredTerminal(e.store, e.events, sessionID)
	return nil
}

// CancelOwnedSession cancels a session only when it belongs to the caller.
func (e *Engine) CancelOwnedSession(userID, sessionID uuid.UUID) error {
	if _, err := e.GetOwnedSession(userID, sessionID); err != nil {
		return err
	}
	return e.CancelSession(sessionID)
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

// GetOwnedSession returns a session only when it belongs to the caller.
func (e *Engine) GetOwnedSession(userID, sessionID uuid.UUID) (*SessionResult, error) {
	if userID == uuid.Nil {
		return nil, fmt.Errorf("session not found")
	}
	result, err := e.GetSession(sessionID)
	if err != nil {
		return nil, err
	}
	if result.UserID != userID {
		return nil, fmt.Errorf("session not found")
	}
	return result, nil
}

// GetSteps returns all steps for a session.
func (e *Engine) GetSteps(sessionID uuid.UUID) ([]StepResult, error) {
	steps, err := e.store.GetSteps(sessionID)
	if err != nil {
		return nil, err
	}
	results := make([]StepResult, len(steps))
	for i := range steps {
		s := steps[i]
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

// GetOwnedSteps returns all execution steps for a caller-owned session.
func (e *Engine) GetOwnedSteps(userID, sessionID uuid.UUID) ([]StepResult, error) {
	if _, err := e.GetOwnedSession(userID, sessionID); err != nil {
		return nil, err
	}
	return e.GetSteps(sessionID)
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
	e.executeFreeFormWithImages(ctx, sessionID, projectID, query, nil, options)
}

func (e *Engine) executeFreeFormWithImages(ctx context.Context, sessionID uuid.UUID, projectID string, query string, images []generationruntime.ImagePart, options map[string]string) {
	ctx, release, err := e.bindSessionRun(ctx, sessionID)
	if err != nil {
		slog.Warn("agent: duplicate execution refused", "session_id", sessionID, "error", err)
		return
	}
	defer release()
	// draw surface 用更高的会话总闸：生成类工具单步预算就有 240s
	//（GenerationStepTimeout），5m 总闸装不下一次长生成 + 修复 + 对话。
	timeout := e.cfg.MaxTimeout
	if options["surface"] == "draw" && e.cfg.DrawMaxTimeout > timeout {
		timeout = e.cfg.DrawMaxTimeout
	}
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	sessionStart := time.Now()
	started := false
	finalStatus := "failed"
	defer e.recordSessionMetrics(sessionStart, "free", "ask", &started, &finalStatus)

	// Recover from panics to prevent sessions stuck at "running" forever.
	defer func() {
		if r := recover(); r != nil {
			slog.Error("agent: panic in executeFreeForm", "session_id", sessionID, "panic", r)
			finalStatus = finishSession(e.store, e.events, sessionID, models.AgentStatusFailed, fmt.Sprintf("internal error (panic): %v", r), 0)
		}
	}()

	if err := e.store.SetRunning(sessionID); err != nil {
		slog.Error("agent: failed to set session running", "session_id", sessionID, "error", err)
		finishSession(e.store, e.events, sessionID, models.AgentStatusFailed, fmt.Sprintf("failed to start: %v", err), 0)
		return
	}
	started = true
	metrics.AgentSessionsInProgress.Inc()

	// Delegate to the unified AgentLoop which handles:
	// - Streaming tool_use mode (when LLM supports StreamingChatCompletionProvider)
	// - Batch tool_use mode (when LLM supports ChatCompletionProvider)
	// All P0-P3 enhancements (context window management, tool result budget,
	// system prompt builder, concurrent execution, etc.) are in the loop.
	e.loop.RunFreeFormWithImages(ctx, sessionID, projectID, query, images, options)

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
func (e *Engine) executeCardStrategy(ctx context.Context, sessionID uuid.UUID, projectID string, start *Strategy, deck *models.Skill, inputJSON string, options map[string]string) {
	ctx, release, err := e.bindSessionRun(ctx, sessionID)
	if err != nil {
		slog.Warn("agent: duplicate execution refused", "session_id", sessionID, "error", err)
		return
	}
	defer release()
	ctx, cancel := context.WithTimeout(ctx, e.cfg.MaxTimeout)
	defer cancel()
	sessionStart := time.Now()
	started := false
	finalStatus := "failed"
	defer e.recordSessionMetrics(sessionStart, deck.Slug, "card", &started, &finalStatus)

	defer func() {
		if r := recover(); r != nil {
			slog.Error("agent: panic in executeCardStrategy", "session_id", sessionID, "panic", r)
			finalStatus = finishSession(e.store, e.events, sessionID, models.AgentStatusFailed, fmt.Sprintf("internal error (panic): %v", r), 0)
		}
	}()

	if err := e.store.SetRunning(sessionID); err != nil {
		slog.Error("agent: failed to set session running", "session_id", sessionID, "error", err)
		finishSession(e.store, e.events, sessionID, models.AgentStatusFailed, fmt.Sprintf("failed to start: %v", err), 0)
		return
	}
	started = true
	metrics.AgentSessionsInProgress.Inc()

	vars := buildSkillRuntimeVars(projectID, sessionID, deck, inputJSON, options)

	stepResult := e.runCardStrategySteps(ctx, cardStrategyStepParams{
		SessionID: sessionID,
		Strategy:  start,
		Vars:      vars,
	})
	if !stepResult.Completed {
		if session, err := e.store.GetSession(sessionID); err == nil {
			finalStatus = string(session.Status)
		}
		return
	}

	finalStatus = e.finalizeCardStrategyOutput(ctx, cardStrategyOutputParams{
		SessionID: sessionID,
		ProjectID: projectID,
		Strategy:  start,
		Vars:      vars,
		History:   stepResult.History,
		StepNum:   stepResult.StepNum,
	})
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
	// result (for example graph entity rows) rather than re-parsing the string.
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
		step.ToolOutput = fmt.Sprintf(`{"error":%q}`, truncate(err.Error(), 500))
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

// RunOrchestrate starts a multi-agent orchestrated analysis.
func (e *Engine) RunOrchestrate(ctx context.Context, projectID, userID uuid.UUID, goal string, maxWorkers int) (*OrchestrateResult, error) {
	loopEntry, _ := e.registry.ForComponent(ComponentLoop)
	orchestrator := NewOrchestrator(e, loopEntry.Provider, loopEntry.Model)
	return orchestrator.Run(ctx, OrchestrateRequest{
		ProjectID:  projectID,
		UserID:     userID,
		Goal:       goal,
		MaxWorkers: maxWorkers,
	})
}
