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
		CardDeckID:            s.CardDeckID,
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
	if s.CardDeckID != nil {
		r.CardDeckSlug = s.Strategy // Strategy field stores the deck slug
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
	skillLoader     *SkillLoader
	memoryStore     MemoryStore
	registry        *ProviderRegistry // Multi-LLM provider registry
	skillRegistry   *SkillRegistry    // Loaded skill definitions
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

	// Load skills from standard directories
	skillLoader := NewSkillLoader(".code-scalpel/skills", "skills")

	// Load and register dynamic skills
	if skills, err := skillLoader.LoadAll(); err == nil && len(skills) > 0 {
		RegisterLoadedSkills(skills)
		slog.Info("agent: loaded dynamic skills", "count", len(skills))
	}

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

	// Load new-style skill definitions (SKILL.md with frontmatter)
	skillReg := NewSkillRegistry()
	for _, dir := range []string{"skills", ".code-scalpel/skills"} {
		if defs, err := LoadSkillsFromDir(dir); err == nil {
			for _, def := range defs {
				skillReg.Register(def)
			}
		}
	}
	if skillReg.Len() > 0 {
		slog.Info("agent: loaded skill definitions", "count", skillReg.Len())
	}

	e := &Engine{
		planner:       NewPlanner(plannerEntry.Provider, plannerEntry.Model),
		executor:      executor,
		synthesizer:   NewSynthesizer(synthEntry.Provider, synthEntry.Model),
		relay:         NewSessionRelay(store, relayEntry.Provider, relayEntry.Model),
		store:         store,
		cfg:           cfg,
		events:        events,
		contextMgr:    contextMgr,
		loop:          loop,
		featureFlags:  ff,
		hookMgr:       hookMgr,
		skillLoader:   skillLoader,
		memoryStore:   memStore,
		registry:      registry,
		skillRegistry: skillReg,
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

// RunCard starts a card-deck-driven session and runs it asynchronously.
func (e *Engine) RunCard(ctx context.Context, projectID, userID uuid.UUID, deck *models.CardDeck, inputJSON string, options map[string]string) (uuid.UUID, error) {
	pid := projectID // copy for pointer
	_ = pid
	strat, err := CardDeckToStrategy(deck)
	if err != nil {
		return uuid.Nil, fmt.Errorf("parse card deck: %w", err)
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

	session, err := e.store.CreateCardSession(&pid, userID, deck, inputJSON, sourceJobID, outputLanguage)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create card session: %w", err)
	}

	allowedTools := ParseAllowedTools(deck)

	switch deck.ExecutionMode {
	case models.CardDeckModeFreeform:
		goal := ""
		if parsed := parseInputJSON(inputJSON); parsed != nil {
			if g, ok := parsed["goal"].(string); ok {
				goal = g
			}
		}
		go e.executeFreeFormFiltered(context.Background(), session.ID, projectID.String(), goal, options, allowedTools)
	default:
		// Strategy mode: run with accumulated context and card deck metadata
		go e.executeCardStrategy(context.Background(), session.ID, projectID.String(), strat, deck, inputJSON, options)
	}

	return session.ID, nil
}

// ListCardDecks returns all available card decks.
func (e *Engine) ListCardDecks() ([]models.CardDeck, error) {
	return e.store.ListCardDecks()
}

// GetCardDeck returns a card deck by slug.
func (e *Engine) GetCardDeck(slug string) (*models.CardDeck, error) {
	return e.store.GetCardDeckBySlug(slug)
}

// GetCardDeckByID returns a card deck by ID.
func (e *Engine) GetCardDeckByID(id uuid.UUID) (*models.CardDeck, error) {
	return e.store.GetCardDeckByID(id)
}

// CreateCardDeck creates a new card deck.
func (e *Engine) CreateCardDeck(deck *models.CardDeck) error {
	return e.store.CreateCardDeck(deck)
}

// UpdateCardDeck updates a card deck.
func (e *Engine) UpdateCardDeck(id uuid.UUID, updates map[string]any) error {
	return e.store.UpdateCardDeck(id, updates)
}

// DeleteCardDeck archives a card deck.
func (e *Engine) DeleteCardDeck(id uuid.UUID) error {
	return e.store.DeleteCardDeck(id)
}

// CopyCardDeck copies a card deck.
func (e *Engine) CopyCardDeck(id uuid.UUID, name, slug string, ownerID uuid.UUID) (*models.CardDeck, error) {
	return e.store.CopyCardDeck(id, name, slug, ownerID)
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

// GetStrategy returns a strategy by name.
func (e *Engine) GetStrategy(name string) (*Strategy, error) {
	return GetStrategy(name)
}

// SessionToDeck extracts a completed session's tool chain into a new card deck.
func (e *Engine) SessionToDeck(sessionID uuid.UUID, name, slug string, description string, ownerID uuid.UUID) (*models.CardDeck, error) {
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

	deck := &models.CardDeck{
		Name:            name,
		Slug:            slug,
		Description:     description,
		Category:        models.CardDeckCategoryCustom,
		ExecutionMode:   models.CardDeckModeStrategy,
		AllowedTools:    string(toolsJSON),
		Steps:           string(stepsJSON),
		SynthesisPrompt: session.Result, // Use the session's synthesis result as prompt hint
		OutputFormat:    session.OutputFormat,
		Visibility:      models.CardDeckVisibilityPrivate,
		OwnerID:         &ownerID,
		Status:          models.CardDeckStatusActive,
	}

	if err := e.store.CreateCardDeck(deck); err != nil {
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

// RunAnalyze starts a strategy-based analysis session and runs it asynchronously.
// Returns the session ID immediately.
func (e *Engine) RunAnalyze(ctx context.Context, projectID, userID uuid.UUID, strategy string, options map[string]string) (uuid.UUID, error) {
	pid := projectID // copy for pointer
	// Try loading from card deck first, fall back to builtin strategies
	deck, deckErr := e.store.GetCardDeckBySlug(strategy)
	if deckErr == nil {
		inputJSON := marshalJSON(map[string]any{
			"strategy": strategy,
			"options":  options,
		})
		return e.RunCard(ctx, projectID, userID, deck, inputJSON, options)
	}

	strat, err := GetStrategy(strategy)
	if err != nil {
		return uuid.Nil, err
	}

	inputJSON := marshalJSON(map[string]any{
		"strategy": strategy,
		"options":  options,
	})

	session, err := e.store.CreateSession(&pid, userID, "analyze", strategy, inputJSON)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create session: %w", err)
	}

	// Run asynchronously
	go e.executeStrategy(context.Background(), session.ID, projectID.String(), strat, options)

	return session.ID, nil
}

// RunAsk starts a free-form question session and runs it asynchronously.
func (e *Engine) RunAsk(ctx context.Context, projectID, userID uuid.UUID, query string, options map[string]string) (uuid.UUID, error) {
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

// RunAdvisorChat starts a global advisor chat session (no project binding).
func (e *Engine) RunAdvisorChat(ctx context.Context, userID uuid.UUID, query string, options map[string]string) (uuid.UUID, error) {
	// Inject advisor mode marker so the loop uses the advisor prompt
	if options == nil {
		options = make(map[string]string)
	}
	options["advisor_mode"] = "true"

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

// RunSkill starts a skill-based freeform agent session.
// The skill's prompt becomes the system prompt, and its allowed_tools filter the tool registry.
func (e *Engine) RunSkill(ctx context.Context, projectID *uuid.UUID, userID uuid.UUID, skillSlug string, userGoal string) (uuid.UUID, error) {
	skill, ok := e.skillRegistry.Get(skillSlug)
	if !ok {
		return uuid.Nil, fmt.Errorf("unknown skill: %s", skillSlug)
	}

	options := map[string]string{
		"skill_mode":   "true",
		"skill_slug":   skill.Slug,
		"skill_prompt": skill.Prompt,
	}
	if len(skill.AllowedTools) > 0 {
		options["skill_allowed_tools"] = strings.Join(skill.AllowedTools, ",")
	}

	inputJSON := marshalJSON(map[string]any{
		"skill":   skillSlug,
		"goal":    userGoal,
		"options": options,
	})

	session, err := e.store.CreateSession(projectID, userID, "skill", skillSlug, inputJSON)
	if err != nil {
		return uuid.Nil, fmt.Errorf("create skill session: %w", err)
	}

	pidStr := ""
	if projectID != nil {
		pidStr = projectID.String()
	}

	// Compose query: user goal + skill context
	query := userGoal
	if query == "" {
		query = skill.Description
	}

	go e.executeFreeForm(context.Background(), session.ID, pidStr, query, options)

	return session.ID, nil
}

// ListSkillDefinitions returns all loaded skill definitions.
func (e *Engine) ListSkillDefinitions() []*SkillDefinition {
	if e.skillRegistry == nil {
		return nil
	}
	return e.skillRegistry.List()
}

// GetSkillDefinition returns a single skill definition by slug.
func (e *Engine) GetSkillDefinition(slug string) (*SkillDefinition, bool) {
	if e.skillRegistry == nil {
		return nil, false
	}
	return e.skillRegistry.Get(slug)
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

// executeStrategy runs a predefined strategy analysis.
func (e *Engine) executeStrategy(ctx context.Context, sessionID uuid.UUID, projectID string, strat *Strategy, options map[string]string) {
	ctx, cancel := context.WithTimeout(ctx, e.cfg.MaxTimeout)
	defer cancel()
	sessionStart := time.Now()
	started := false
	finalStatus := "failed"
	defer e.recordSessionMetrics(sessionStart, strat.Name, "analyze", &started, &finalStatus)

	// Recover from panics to prevent sessions stuck at "running" forever.
	defer func() {
		if r := recover(); r != nil {
			slog.Error("agent: panic in executeStrategy", "session_id", sessionID, "panic", r)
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

	var history []stepRecord
	stepNum := 0

	// Execute predefined strategy steps
	for _, planned := range strat.Steps {
		// Check context timeout before each step.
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

		// Replace project_id placeholder
		args := strings.ReplaceAll(planned.ArgsTemplate, "{{project_id}}", projectID)

		record := e.executeToolStep(ctx, sessionID, stepNum, planned.ToolName, args, planned.Description)
		history = append(history, record)
	}

	// Check context again before synthesis.
	if ctx.Err() != nil {
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("timed out before synthesis after %d steps", stepNum), stepNum)
		e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
		return
	}

	// Synthesize final report
	report, err := e.synthesizer.Synthesize(ctx, strat.Description, history, strat.SynthesisPrompt)
	if err != nil {
		slog.Error("agent: synthesis failed", "session_id", sessionID, "error", err)
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("synthesis failed: %v", err), stepNum)
		e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
		return
	}

	finalStatus = "success"
	if err := e.store.SetSuccess(sessionID, report, stepNum); err != nil {
		slog.Error("agent: failed to save success", "session_id", sessionID, "error", err)
	}
	e.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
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
func (e *Engine) executeCardStrategy(ctx context.Context, sessionID uuid.UUID, projectID string, strat *Strategy, deck *models.CardDeck, inputJSON string, options map[string]string) {
	ctx, cancel := context.WithTimeout(ctx, e.cfg.MaxTimeout)
	defer cancel()
	sessionStart := time.Now()
	started := false
	finalStatus := "failed"
	defer e.recordSessionMetrics(sessionStart, deck.Slug, "card", &started, &finalStatus)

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

		// Accumulate step output for next steps (keyed by tool name)
		if record.Status == "success" && record.Output != "" {
			vars["step."+planned.ToolName] = record.Output
		}
	}

	// Handle output based on format
	session, _ := e.store.GetSession(sessionID)
	outputFormat := models.CardDeckOutputReport
	if session != nil {
		outputFormat = session.OutputFormat
	}

	if outputFormat == models.CardDeckOutputArtifact {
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

	report, err := e.synthesizer.Synthesize(ctx, strat.Description, history, strat.SynthesisPrompt)
	if err != nil {
		slog.Error("agent: synthesis failed", "session_id", sessionID, "error", err)
		_ = e.store.SetFailed(sessionID, fmt.Sprintf("synthesis failed: %v", err), stepNum)
		e.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
		return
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
	output, err := executor.Execute(stepCtx, toolName, argsJSON)

	if err != nil && isTransientError(err) {
		slog.Warn("agent: transient tool error, retrying once", "tool", toolName, "error", err)
		retryCtx, retryCancel := context.WithTimeout(ctx, e.cfg.StepTimeout)
		output, err = executor.Execute(retryCtx, toolName, argsJSON)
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

	e.events.emit(sessionID, Event{Type: "step_complete", Data: StepCompleteData{
		StepNumber: stepNum,
		StepType:   "act",
		ToolName:   toolName,
		Status:     record.Status,
		DurationMs: int(duration.Milliseconds()),
		Output:     truncate(record.Output, 2000),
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
