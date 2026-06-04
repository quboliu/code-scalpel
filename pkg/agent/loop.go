package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// maxOutputTokensRecoveryLimit is how many times we auto-continue
// when the LLM hits its output token limit mid-generation.
const maxOutputTokensRecoveryLimit = 3

const (
	listSkillsToolName = "list_skills"
	useSkillToolName   = "use_skill"
)

type liveToolScopeContextKey struct{}

// liveToolScope is the per-RunFreeForm, in-memory view of tools that remain
// available after progressive-disclosure skills are pulled into context. It is
// intentionally session-local and never persisted.
type liveToolScope struct {
	sessionID uuid.UUID
	base      *ToolRegistry

	mu      sync.RWMutex
	names   []string
	nameSet map[string]struct{}
	version int
	enforce bool
}

func newLiveToolScope(sessionID uuid.UUID, base *ToolRegistry) *liveToolScope {
	names := []string{}
	if base != nil {
		names = base.Names()
	}
	return &liveToolScope{
		sessionID: sessionID,
		base:      base,
		names:     append([]string(nil), names...),
		nameSet:   toolNameSet(names),
	}
}

func withLiveToolScope(ctx context.Context, scope *liveToolScope) context.Context {
	if scope == nil {
		return ctx
	}
	return context.WithValue(ctx, liveToolScopeContextKey{}, scope)
}

func liveToolScopeFromContext(ctx context.Context) (*liveToolScope, bool) {
	scope, ok := ctx.Value(liveToolScopeContextKey{}).(*liveToolScope)
	return scope, ok && scope != nil
}

// ApplyUseSkillToolScope intersects the current live tool scope with a skill's
// allowed_tools. It is a no-op outside AgentLoop-managed contexts, which keeps
// direct use_skill tests and non-loop callers backward-compatible.
func ApplyUseSkillToolScope(ctx context.Context, skillSlug string, allowedTools []string) {
	scope, ok := liveToolScopeFromContext(ctx)
	if !ok {
		return
	}
	scope.applyUseSkill(skillSlug, allowedTools)
}

func (s *liveToolScope) activeRegistry() *ToolRegistry {
	if s == nil || s.base == nil {
		return NewToolRegistry()
	}
	s.mu.RLock()
	names := append([]string(nil), s.names...)
	s.mu.RUnlock()
	return s.base.Filter(names)
}

func (s *liveToolScope) currentVersion() int {
	if s == nil {
		return 0
	}
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.version
}

func (s *liveToolScope) allows(toolName string) bool {
	if s == nil {
		return true
	}
	s.mu.RLock()
	defer s.mu.RUnlock()
	if !s.enforce {
		return true
	}
	_, ok := s.nameSet[toolName]
	return ok
}

func (s *liveToolScope) applyUseSkill(skillSlug string, allowedTools []string) {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.enforce = true
	if hasToolWildcard(allowedTools) {
		return
	}

	before := append([]string(nil), s.names...)
	beforeSet := toolNameSet(before)
	allowed := cleanToolNames(allowedTools)
	allowedSet := toolNameSet(allowed)

	after := make([]string, 0, len(before))
	for _, name := range before {
		if _, ok := allowedSet[name]; ok || isProgressiveDisclosureControlTool(name) {
			after = append(after, name)
		}
	}
	if equalToolNames(before, after) {
		return
	}

	afterSet := toolNameSet(after)
	removed := missingFromSet(before, afterSet)
	ignored := missingFromSet(allowed, beforeSet)

	s.names = after
	s.nameSet = afterSet
	s.version++

	slog.Info("agent: use_skill narrowed live tools",
		"session_id", s.sessionID.String(),
		"skill_slug", skillSlug,
		"before_count", len(before),
		"after_count", len(after),
		"before_tools", before,
		"after_tools", after,
		"removed_tools", removed,
		"ignored_tools", ignored,
	)
}

func hasToolWildcard(names []string) bool {
	for _, name := range names {
		if strings.TrimSpace(name) == "*" {
			return true
		}
	}
	return false
}

func cleanToolNames(names []string) []string {
	out := make([]string, 0, len(names))
	seen := make(map[string]struct{}, len(names))
	for _, name := range names {
		name = strings.TrimSpace(name)
		if name == "" || name == "*" {
			continue
		}
		if _, ok := seen[name]; ok {
			continue
		}
		seen[name] = struct{}{}
		out = append(out, name)
	}
	return out
}

func toolNameSet(names []string) map[string]struct{} {
	out := make(map[string]struct{}, len(names))
	for _, name := range names {
		out[name] = struct{}{}
	}
	return out
}

func isProgressiveDisclosureControlTool(name string) bool {
	return name == listSkillsToolName || name == useSkillToolName
}

func equalToolNames(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func missingFromSet(names []string, set map[string]struct{}) []string {
	out := make([]string, 0)
	seen := make(map[string]struct{}, len(names))
	for _, name := range names {
		if _, duplicate := seen[name]; duplicate {
			continue
		}
		seen[name] = struct{}{}
		if _, ok := set[name]; !ok {
			out = append(out, name)
		}
	}
	return out
}

// AgentLoop is the core execution loop for the agent engine.
// It supports two modes:
//   - Native tool_use mode: uses the LLM's built-in tool calling
//   - Planner mode: uses a separate Planner LLM call (legacy/fallback)
//
// The mode is auto-selected based on the LLM provider's capabilities.
type AgentLoop struct {
	llm        CompletionProvider
	model      string
	registry   *ToolRegistry
	executor   ToolExecutor // Used by Planner mode for compatibility
	contextMgr *ContextManager
	events     *broadcaster
	store      *SessionStore
	cfg        config.AgentConfig

	// P0/P1 enhancements
	promptBuilder    *SystemPromptBuilder
	tokenTracker     *TokenTracker
	contextWindowMgr *ContextWindowManager
	resultMgr        *ToolResultManager
	dispatcher       *ToolDispatcher   // registry-based dispatch with middleware
	featureFlags     *FeatureFlags     // runtime feature switches (set by Engine)
	hookMgr          *HookManager      // runtime hooks (set by Engine)
	memoryStore      MemoryStore       // optional file-based memory (set by Engine)
	safetyClassifier *SafetyClassifier // tool risk classification (set by Engine)
	permissionStore  *PermissionStore  // user permission checks (set by Engine)
	providerRegistry *ProviderRegistry // multi-LLM provider registry (set by Engine)

	// Unified conversation memory (ADR 0016 §一/二/六, task step 0c). When
	// convStore + windowFn + toLLMFn are all set AND the request carries a
	// conversation_id, the loop loads prior history, windows it to budget, and
	// prepends it before the current query; it also persists every produced
	// message (user / assistant(+tool_use) / tool_result) back to the store as
	// the full-fidelity replay source. All three are injected from the API
	// wiring layer (router.go) to avoid an import cycle with the
	// pkg/agent/contextmanager subpackage — windowFn/toLLMFn are thin closures
	// over contextmanager.WindowToBudget / ToLLMMessages.
	convStore *ConversationStore
	windowFn  func(history []Message) []Message
	toLLMFn   func(rows []models.Message) []Message

	// Phase 2 compaction (ADR 0016 §六). Optional — when nil the loop stays on pure
	// Phase 1 windowing with zero behavior change. Injected from router.go over the
	// contextmanager subpackage (loop stays import-cycle-free). All three are thin
	// closures over contextmanager.{MessagesAfterCompactBoundary, Compactor, …}:
	//   - afterBoundaryFn slices a loaded history to start at the last compact
	//     boundary (CC getMessagesAfterCompactBoundary), so resume replays from the
	//     summary rather than the whole already-summarized prefix.
	//   - compactFn runs the over-budget check + cheap-model summarization; on
	//     success it returns the boundary marker message + the kept-verbatim recent
	//     turn groups; ok=false means "fall back to windowing".
	//   - boundaryReplayFn rewrites compact_boundary blocks into a plain text user
	//     message so the summary actually reaches the model (the provider's text
	//     extractor ignores the compact_boundary block type otherwise).
	afterBoundaryFn   func(history []Message) []Message
	compactFn         func(ctx context.Context, history []Message) (boundary Message, recent []Message, ok bool, err error)
	boundaryReplayFn  func(history []Message) []Message
	maxCompactFailure int
	compactFailures   map[uuid.UUID]int
	compactFailuresMu sync.Mutex

	// Planner mode components (fallback when LLM doesn't support tool_use)
	planner     *Planner
	synthesizer *Synthesizer
}

// SetConversationMemory injects the unified conversation store plus the windowing
// and conversion closures (ADR 0016 §六). windowFn windows a loaded history to the
// token budget without splitting tool_use↔tool_result pairs; toLLMFn converts
// stored rows back into loop messages. Wired from router.go over the
// pkg/agent/contextmanager subpackage to keep the loop free of that import.
func (l *AgentLoop) SetConversationMemory(
	store *ConversationStore,
	windowFn func(history []Message) []Message,
	toLLMFn func(rows []models.Message) []Message,
) {
	l.convStore = store
	l.windowFn = windowFn
	l.toLLMFn = toLLMFn
}

// SetCompactor wires Phase 2 full compaction (ADR 0016 §六). It is optional and
// independent of SetConversationMemory: when left unset the loop runs pure Phase 1
// windowing with zero behavior change. The three closures are thin wrappers over
// the contextmanager subpackage (afterBoundary = MessagesAfterCompactBoundary,
// compact = Compactor.ShouldCompact+Compact with an injected summarizer, replay =
// boundary→text rewrite), supplied from router.go to keep the loop import-cycle-
// free. maxFailures is the consecutive-failure circuit breaker (CC
// MAX_CONSECUTIVE_AUTOCOMPACT_FAILURES); <=0 defaults to 3.
func (l *AgentLoop) SetCompactor(
	afterBoundaryFn func(history []Message) []Message,
	compactFn func(ctx context.Context, history []Message) (boundary Message, recent []Message, ok bool, err error),
	boundaryReplayFn func(history []Message) []Message,
	maxFailures int,
) {
	if maxFailures <= 0 {
		maxFailures = 3
	}
	l.afterBoundaryFn = afterBoundaryFn
	l.compactFn = compactFn
	l.boundaryReplayFn = boundaryReplayFn
	l.maxCompactFailure = maxFailures
	l.compactFailures = make(map[uuid.UUID]int)
}

// NewAgentLoop creates a new agent loop.
func NewAgentLoop(
	llm CompletionProvider,
	model string,
	registry *ToolRegistry,
	executor ToolExecutor,
	store *SessionStore,
	events *broadcaster,
	contextMgr *ContextManager,
	cfg config.AgentConfig,
) *AgentLoop {
	tokenTracker := NewTokenTracker()

	// Compact strategies in order of cheapness: micro → snip → truncate → summarize
	strategies := []CompactStrategy{
		&MicroCompactStrategy{}, // time-decay on tool results (no LLM)
		&SnipStrategy{},         // remove error results (no LLM)
		&TruncateStrategy{KeepRecent: 6, MaxChars: 500},
		&SummarizeStrategy{LLM: llm, Model: model}, // LLM-based summary (most expensive)
	}

	cwCfg := DefaultContextWindowConfig()
	if cfg.ContextWindowSize > 0 {
		cwCfg.ContextWindowSize = cfg.ContextWindowSize
	}
	if cfg.ReservedOutputTokens > 0 {
		cwCfg.ReservedOutputTokens = cfg.ReservedOutputTokens
	}

	resultLimits := DefaultToolResultLimits()
	storePath := filepath.Join(os.TempDir(), "code-scalpel", "tool-results")

	// Build dispatcher with cross-cutting middleware
	dispatcher := NewToolDispatcher(registry)
	dispatcher.Use(&LoggingMiddleware{})
	// HookMiddleware is added per-session in runNativeToolUse (needs SessionID)

	return &AgentLoop{
		llm:              llm,
		model:            model,
		registry:         registry,
		executor:         executor,
		contextMgr:       contextMgr,
		events:           events,
		store:            store,
		cfg:              cfg,
		promptBuilder:    NewSystemPromptBuilder(),
		tokenTracker:     tokenTracker,
		contextWindowMgr: NewContextWindowManager(cwCfg, tokenTracker, strategies),
		resultMgr:        NewToolResultManager(resultLimits, storePath),
		dispatcher:       dispatcher,
		planner:          NewPlanner(llm, model),
		synthesizer:      NewSynthesizer(llm, model),
	}
}

// Registry returns the tool registry for introspection.
func (l *AgentLoop) Registry() *ToolRegistry { return l.registry }

// SupportsNativeToolUse returns true if the LLM supports native tool_use mode.
func (l *AgentLoop) SupportsNativeToolUse() bool {
	if chatLLM, ok := l.llm.(ChatCompletionProvider); ok {
		return chatLLM.SupportsToolUse()
	}
	return false
}

// SupportsStreaming returns true if the LLM supports streaming responses.
func (l *AgentLoop) SupportsStreaming() bool {
	if streamLLM, ok := l.llm.(StreamingChatCompletionProvider); ok {
		return streamLLM.SupportsStreaming()
	}
	return false
}

// RunFreeForm executes a free-form analysis session.
// Auto-selects the best mode: streaming > native tool_use > planner.
// effectiveMaxSteps returns the per-request step ceiling. A caller may tighten the
// budget via options["max_steps"] (e.g. QA pins a smaller budget to curb tool-call
// fan-out); the override only ever LOWERS the ceiling — values <=0, unparseable, or
// >= the global cfg.MaxSteps fall back to the global default, so a request can never
// raise its own budget above the operator-configured AGENT_MAX_STEPS.
func (l *AgentLoop) effectiveMaxSteps(options map[string]string) int {
	if options != nil {
		if raw, ok := options["max_steps"]; ok && raw != "" {
			if n, err := strconv.Atoi(raw); err == nil && n > 0 && n < l.cfg.MaxSteps {
				return n
			}
		}
	}
	return l.cfg.MaxSteps
}

func (l *AgentLoop) RunFreeForm(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string) {
	// Seed the per-call ctx with the authenticated acting user (trusted
	// options["user_id"], set server-side from auth — never LLM-supplied) so
	// owner-scoped write tools (e.g. save_diagram) can resolve the owner without
	// trusting tool args. Additive: a missing/invalid user_id leaves ctx
	// unchanged and those tools fail closed.
	if uidStr := options["user_id"]; uidStr != "" {
		if uid, err := uuid.Parse(uidStr); err == nil {
			ctx = WithActorUserID(ctx, uid)
		}
	}
	if l.SupportsStreaming() {
		l.runStreamingNativeToolUse(ctx, sessionID, projectID, query, options)
	} else if l.SupportsNativeToolUse() {
		l.runNativeToolUse(ctx, sessionID, projectID, query, options)
	} else {
		l.runPlannerBased(ctx, sessionID, projectID, query, options)
	}
}

// convMemoryContext carries the resolved conversation handle for a store-backed
// run. parentID tracks the current tip so each AppendMessage parents the next.
type convMemoryContext struct {
	convID      uuid.UUID
	parentID    *uuid.UUID
	isSidechain bool
	agentID     string
}

// beginConversationMemory resolves the conversation for this request (gated on a
// non-empty conversation_id option) and returns the prior history windowed to
// budget, ready to PREPEND before the current query, plus a context handle to
// persist subsequent messages. It returns (nil, nil) when memory is disabled or
// not requested — callers then fall back to the legacy single-turn behavior with
// zero regression.
//
// Gating (ADR 0016 §九, task step 0c): memory is active only when (a) the store +
// closures are injected, (b) options carry a non-empty conversation_id, and (c)
// options carry a parseable user_id. Any miss → (nil, nil), legacy path.
func (l *AgentLoop) beginConversationMemory(options map[string]string) ([]Message, *convMemoryContext) {
	if l.convStore == nil || l.windowFn == nil || l.toLLMFn == nil {
		return nil, nil
	}
	// Conversation identity must be a real per-thread id (e.g. AdvisorConversation.ID).
	// A non-UUID conversation_id (e.g. a legacy sentinel) has no thread identity →
	// stay single-turn rather than collapse threads by coarse scope.
	cid := options["conversation_id"]
	if cid == "" {
		return nil, nil
	}
	convID, err := uuid.Parse(cid)
	if err != nil {
		return nil, nil
	}
	userIDStr := options["user_id"]
	if userIDStr == "" {
		return nil, nil
	}
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return nil, nil
	}

	surface := options["surface"]
	if surface == "" {
		surface = "cody"
	}
	var entityID *uuid.UUID
	if eid := options["entity_id"]; eid != "" {
		if parsed, err := uuid.Parse(eid); err == nil {
			entityID = &parsed
		}
	}

	conv, err := l.convStore.GetOrCreateConversationByID(convID, surface, entityID, userID)
	if err != nil {
		slog.Warn("agent: conversation memory get-or-create failed, falling back to single-turn",
			"surface", surface, "error", err)
		return nil, nil
	}

	// LoadHistory already returns loop-shaped []Message (oldest → newest),
	// unmarshalling each stored row's content blocks via the 0a store. We then
	// window it to budget; the standalone toLLMFn (contextmanager.ToLLMMessages)
	// is retained for callers that need to convert raw models.Message rows.
	loaded, err := l.convStore.LoadHistory(conv.ID)
	if err != nil {
		slog.Warn("agent: conversation memory load failed, falling back to single-turn",
			"conversation_id", conv.ID.String(), "error", err)
		// We can still persist this turn even if loading prior history failed.
		return nil, &convMemoryContext{convID: conv.ID, parentID: conv.LeafID}
	}

	mc := &convMemoryContext{convID: conv.ID, parentID: conv.LeafID}

	// Phase 2 (ADR 0016 §六): resume from the last compact boundary, then — if still
	// over budget — summarize the older turn groups via the cheap model and persist a
	// new boundary marker. All compaction is group-granular (never splits a
	// tool_use↔tool_result pair). Pure Phase 1 windowing remains the final fallback,
	// so behavior is unchanged when no compactor is wired.
	if l.afterBoundaryFn != nil {
		loaded = l.afterBoundaryFn(loaded)
	}
	loaded = l.maybeCompact(mc, loaded)

	history := l.windowFn(loaded)
	// Rewrite the compact_boundary block (if any survived windowing at the head) into
	// a plain text message so the summary actually reaches the model — the provider's
	// text extractor ignores the compact_boundary block type.
	if l.boundaryReplayFn != nil {
		history = l.boundaryReplayFn(history)
	}
	return history, mc
}

// maybeCompact runs Phase 2 compaction on a loaded history when a compactor is
// wired. On a successful compaction it persists the boundary marker to the store
// (so it survives restart and future loads resume after it) and returns
// [boundary] ++ recent. The consecutive-failure circuit breaker (CC
// MAX_CONSECUTIVE_AUTOCOMPACT_FAILURES) stops retrying a conversation whose
// compaction keeps failing, so we never spin in a doomed compact loop. Any miss
// (no compactor, breaker tripped, not over budget, summarizer error) returns the
// input untouched — Phase 1 windowing then handles the over-budget case.
func (l *AgentLoop) maybeCompact(mc *convMemoryContext, loaded []Message) []Message {
	if l.compactFn == nil || mc == nil {
		return loaded
	}
	if l.compactFailureCount(mc.convID) >= l.maxCompactFailure {
		slog.Warn("agent: compaction circuit breaker tripped, skipping compact",
			"conversation_id", mc.convID.String(), "max_failures", l.maxCompactFailure)
		return loaded
	}

	boundary, recent, ok, err := l.compactFn(context.Background(), loaded)
	if err != nil {
		n := l.bumpCompactFailure(mc.convID)
		slog.Warn("agent: compaction failed, falling back to windowing",
			"conversation_id", mc.convID.String(), "consecutive_failures", n, "error", err)
		return loaded
	}
	if !ok {
		// Nothing to compact (under budget / nothing older than keep-recent). Not a
		// failure — leave the breaker untouched.
		return loaded
	}

	// Persist the boundary marker so resume/replay starts after it (落库, 跨重启存活).
	l.persistMessage(mc, RoleSystem, boundary.Content)
	l.resetCompactFailure(mc.convID)
	slog.Info("agent: conversation compacted",
		"conversation_id", mc.convID.String(), "kept_recent_msgs", len(recent))

	out := make([]Message, 0, len(recent)+1)
	out = append(out, boundary)
	out = append(out, recent...)
	return out
}

func (l *AgentLoop) compactFailureCount(convID uuid.UUID) int {
	l.compactFailuresMu.Lock()
	defer l.compactFailuresMu.Unlock()
	if l.compactFailures == nil {
		return 0
	}
	return l.compactFailures[convID]
}

func (l *AgentLoop) bumpCompactFailure(convID uuid.UUID) int {
	l.compactFailuresMu.Lock()
	defer l.compactFailuresMu.Unlock()
	if l.compactFailures == nil {
		l.compactFailures = make(map[uuid.UUID]int)
	}
	l.compactFailures[convID]++
	return l.compactFailures[convID]
}

func (l *AgentLoop) resetCompactFailure(convID uuid.UUID) {
	l.compactFailuresMu.Lock()
	defer l.compactFailuresMu.Unlock()
	if l.compactFailures != nil {
		delete(l.compactFailures, convID)
	}
}

// persistMessage appends one full-fidelity message to the conversation store and
// advances the tip (parentID) so the next message chains off it. The loop uses
// RoleTool for tool_result carrier messages; on storage these are normalized to
// the "user" role (the Anthropic shape: tool_result blocks ride a user message),
// keeping LoadHistory → ToLLMMessages round-trippable. No-op when memory is off.
func (l *AgentLoop) persistMessage(mc *convMemoryContext, role Role, content []ContentBlock) {
	if mc == nil || l.convStore == nil {
		return
	}
	if len(content) == 0 {
		return
	}
	storeRole := role
	if storeRole == RoleTool {
		storeRole = RoleUser
	}
	msg, err := l.convStore.AppendMessage(mc.convID, storeRole, content, mc.parentID, mc.isSidechain, mc.agentID)
	if err != nil {
		slog.Warn("agent: conversation memory append failed",
			"conversation_id", mc.convID.String(), "role", string(storeRole), "error", err)
		return
	}
	mc.parentID = &msg.ID
}

// SummarizeHistory renders a slice of conversation messages to a flat text
// transcript and asks the loop's LLM to compress it under the supplied system
// prompt (the 9-section CompactSummaryInstructions). It is the default Summarizer
// behind Phase 2 compaction — kept here because the loop already owns an LLM
// provider + model, and the contextmanager subpackage stays LLM-free. The
// transcript only renders block TEXT (text / tool name / tool_result content), it
// never replays raw tool_use↔tool_result pairs, so the cheap model sees readable
// prose and there is no pairing to break.
func (l *AgentLoop) SummarizeHistory(ctx context.Context, history []Message, systemPrompt string) (string, error) {
	var sb strings.Builder
	for _, m := range history {
		sb.WriteString("[")
		sb.WriteString(string(m.Role))
		sb.WriteString("] ")
		for _, b := range m.Content {
			switch b.Type {
			case "text":
				sb.WriteString(b.Text)
			case "tool_use":
				sb.WriteString(fmt.Sprintf("(调用工具 %s 参数 %s)", b.ToolName, truncate(string(b.Input), 500)))
			case "tool_result":
				sb.WriteString(fmt.Sprintf("(工具结果 %s)", truncate(b.Content, 800)))
			}
			sb.WriteString(" ")
		}
		sb.WriteString("\n")
	}
	resp, err := l.llm.Complete(ctx, CompletionRequest{
		Model:        l.model,
		SystemPrompt: systemPrompt,
		UserPrompt:   sb.String(),
	})
	if err != nil {
		return "", err
	}
	return resp.Content, nil
}

// runStreamingNativeToolUse implements the streaming variant of the native loop.
// Tools begin executing as soon as their parameters are fully streamed,
// and text deltas are pushed to the frontend in real time.
func (l *AgentLoop) runStreamingNativeToolUse(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string) {
	streamLLM := l.llm.(StreamingChatCompletionProvider)

	// Write back token metrics on exit
	defer func() {
		promptTotal, completionTotal := l.tokenTracker.TotalTokens()
		_ = l.store.UpdateTokenMetrics(sessionID, promptTotal, completionTotal)
	}()

	// Conversation memory (ADR 0016 §六): when enabled, prepend windowed prior
	// history before the current query, then persist this turn's user message.
	priorHistory, memCtx := l.beginConversationMemory(options)
	userMsg := TextMessage(RoleUser, query)
	messages := append(append([]Message{}, priorHistory...), userMsg)
	l.persistMessage(memCtx, RoleUser, userMsg.Content)

	// Skill mode: filter tools to allowed set
	activeRegistry := l.registry
	if _, isPublic := options["public_advisor_mode"]; isPublic {
		activeRegistry = l.registry.Filter([]string{})
	} else if allowedCSV, ok := options["skill_allowed_tools"]; ok && allowedCSV != "" {
		allowed := strings.Split(allowedCSV, ",")
		activeRegistry = l.registry.Filter(allowed)
	}
	toolScope := newLiveToolScope(sessionID, activeRegistry)
	ctx = withLiveToolScope(ctx, toolScope)

	// Memory recall for streaming path — search project + global memories
	var relevantMemories []MemoryEntry
	if l.memoryStore != nil {
		// Project-specific memories
		if projectID != "" {
			if projMem, err := l.memoryStore.Search(projectID, query, 3); err == nil {
				relevantMemories = append(relevantMemories, projMem...)
			}
		}
		// Global memories (always recall)
		if globalMem, err := l.memoryStore.Search("", query, 3); err == nil {
			relevantMemories = append(relevantMemories, globalMem...)
		}
		// Touch recalled memories and emit event
		if len(relevantMemories) > 0 {
			for _, m := range relevantMemories {
				_ = l.memoryStore.Touch(m.ID)
			}
			l.events.emit(sessionID, Event{Type: "memory_recall", Data: map[string]any{
				"count": len(relevantMemories), "memories": relevantMemories,
			}})
		}
	}

	stepNum := 0
	maxTokensRecoveryCount := 0

	maxSteps := l.effectiveMaxSteps(options)
	for round := 0; round < maxSteps; round++ {
		activeRegistry = toolScope.activeRegistry()
		tools := activeRegistry.ToToolDefinitions()

		if cancelled, _ := l.store.IsCancelled(sessionID); cancelled {
			_ = l.store.SetFailed(sessionID, "cancelled by user", stepNum)
			return
		}
		if ctx.Err() != nil {
			_ = l.store.SetFailed(sessionID, "execution timed out", stepNum)
			l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
			return
		}

		// Context window management
		compactAction := l.contextWindowMgr.ShouldCompact()
		if compactAction == CompactAuto || compactAction == CompactBlocking {
			if compacted, result, err := l.contextWindowMgr.RunCompact(ctx, messages); err == nil && result != nil {
				messages = compacted
				l.contextWindowMgr.RecordSuccess()
				l.events.emit(sessionID, Event{Type: "context_compact", Data: map[string]any{
					"strategy": result.Strategy, "before_tokens": result.BeforeTokens, "after_tokens": result.AfterTokens,
				}})
			} else {
				l.contextWindowMgr.RecordFailure()
			}
		} else if compactAction == CompactCircuitBreaker {
			break
		}

		promptCtx := &PromptContext{
			ProjectID:        projectID,
			Model:            l.model,
			ToolNames:        activeRegistry.Names(),
			ToolCount:        activeRegistry.Len(),
			ContextWindow:    l.contextWindowMgr.EffectiveWindowSize(),
			TotalTokens:      l.tokenTracker.LastContextTokens(),
			RelevantMemories: relevantMemories,
			Options:          options, // W7 P1: per-request toggles (graph_first_disabled, etc.)
		}
		if cp, ok := options["custom_prompt"]; ok && cp != "" {
			promptCtx.CustomPrompt = cp
		}
		// Skill mode: inject skill prompt as custom prompt override
		if skillPrompt, ok := options["skill_prompt"]; ok && skillPrompt != "" {
			promptCtx.CustomPrompt = skillPrompt
		}

		// Select prompt builder based on execution mode
		promptBuilder := l.promptBuilder
		if _, isPublicAdvisor := options["public_advisor_mode"]; isPublicAdvisor {
			promptBuilder = NewPublicAdvisorPromptBuilder()
		} else if _, isAdvisor := options["advisor_mode"]; isAdvisor {
			promptBuilder = NewAdvisorPromptBuilder()
		} else if _, isSkill := options["skill_mode"]; isSkill {
			promptBuilder = NewSkillPromptBuilder()
		}
		systemPromptBlocks := promptBuilder.BuildBlocks(promptCtx)

		// Start streaming
		eventCh, err := streamLLM.ChatCompleteStream(ctx, ChatCompletionRequest{
			Model:              l.model,
			SystemPromptBlocks: systemPromptBlocks,
			Messages:           messages,
			Tools:              tools,
		})
		if err != nil {
			if isPromptTooLongError(err) {
				if compacted, _, compactErr := l.contextWindowMgr.RunCompact(ctx, messages); compactErr == nil {
					messages = compacted
					continue
				}
			}
			_ = l.store.SetFailed(sessionID, fmt.Sprintf("LLM stream failed: %v", err), stepNum)
			l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
			return
		}

		// Consume stream events
		assembler := NewStreamAssembler()
		type toolExecResult struct {
			tu    *pendingToolUse
			block ContentBlock
		}
		toolResultCh := make(chan toolExecResult, 10)
		pendingTools := 0

		for event := range eventCh {
			if event.Type == "error" {
				slog.Error("agent: stream error", "session_id", sessionID, "error", event.Error)
				break
			}

			// Forward text deltas to frontend immediately
			if event.Type == "text_delta" {
				l.events.emit(sessionID, Event{Type: "text_delta", Data: map[string]string{"text": event.Text}})
			}
			if event.Type == "thinking_delta" {
				l.events.emit(sessionID, Event{Type: "thinking_delta", Data: map[string]string{"text": event.Text}})
			}
			if event.Type == "tool_use_start" {
				l.events.emit(sessionID, Event{Type: "tool_use_start", Data: map[string]any{
					"tool_use_id": event.ToolUseID, "tool_name": event.ToolName,
				}})
			}

			// Assemble and start executing completed tools immediately
			completedTU := assembler.Feed(event)
			if completedTU != nil {
				stepNum++
				sn := stepNum
				pendingTools++
				runTool := func(tu *pendingToolUse, stepN int) {
					block := l.executeNativeToolStepWithNum(ctx, sessionID, stepN, ContentBlock{
						Type:      "tool_use",
						ToolUseID: tu.ID,
						ToolName:  tu.Name,
						Input:     tu.InputBuf,
					})
					toolResultCh <- toolExecResult{tu: tu, block: block}
				}
				if completedTU.Name == useSkillToolName {
					runTool(completedTU, sn)
				} else {
					go runTool(completedTU, sn)
				}
			}
		}

		// Wait for all in-flight tool executions to finish
		var toolResultBlocks []ContentBlock
		for i := 0; i < pendingTools; i++ {
			res := <-toolResultCh
			toolResultBlocks = append(toolResultBlocks, res.block)
		}

		// Build final result from assembler
		result := assembler.Result()
		l.tokenTracker.UpdateWithProvider(l.llm.Name(), TokenUsage{
			InputTokens: result.PromptTokens, OutputTokens: result.CompletionTokens,
		})
		metrics.AgentLLMCallsTotal.WithLabelValues("native_stream", "success").Inc()

		// Append assistant message
		messages = append(messages, Message{Role: RoleAssistant, Content: result.Content})
		l.persistMessage(memCtx, RoleAssistant, result.Content)

		switch result.StopReason {
		case StopReasonEndTurn:
			finalText := ExtractText(result.Content)
			_ = l.store.SetSuccess(sessionID, finalText, stepNum)
			l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: finalText}})
			l.extractMemoriesAsync(projectID, finalText)
			return

		case StopReasonToolUse:
			// Tool results are already collected from the goroutines above
			if len(toolResultBlocks) > 0 {
				messages = append(messages, Message{Role: RoleTool, Content: toolResultBlocks})
				l.persistMessage(memCtx, RoleTool, toolResultBlocks)
			}

		case StopReasonMaxTokens:
			maxTokensRecoveryCount++
			if maxTokensRecoveryCount > maxOutputTokensRecoveryLimit {
				finalText := ExtractText(result.Content)
				if finalText == "" {
					finalText = "输出已达到最大 token 限制。"
				}
				_ = l.store.SetSuccess(sessionID, finalText, stepNum)
				l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: finalText}})
				return
			}
			l.events.emit(sessionID, Event{Type: "max_tokens_continue", Data: map[string]any{
				"recovery_count": maxTokensRecoveryCount,
			}})
		}
	}

	finalText := ExtractText(messages[len(messages)-1].Content)
	if finalText == "" {
		finalText = "分析已达到最大步数限制，基于已收集的信息结束。"
	}
	_ = l.store.SetSuccess(sessionID, finalText, stepNum)
	l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: finalText}})
}

// runNativeToolUse implements the native tool_use agent loop.
// This is the primary mode when the LLM supports tool calling.
//
// Flow:
//
//	User prompt → messages[] → LLM API (with tools) → response
//	                              ↓
//	                    stop_reason == "tool_use"?
//	                       ↙        ↘
//	                     yes         no
//	                      ↓           ↓
//	               execute tools   return text (done)
//	               append result
//	                 loop ←────────┘
func (l *AgentLoop) runNativeToolUse(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string) {
	chatLLM := l.llm.(ChatCompletionProvider)

	// Write back token metrics on exit
	defer func() {
		promptTotal, completionTotal := l.tokenTracker.TotalTokens()
		_ = l.store.UpdateTokenMetrics(sessionID, promptTotal, completionTotal)
	}()

	// Conversation memory (ADR 0016 §六): prepend windowed prior history before
	// the current query, then persist this turn's user message.
	priorHistory, memCtx := l.beginConversationMemory(options)
	userMsg := TextMessage(RoleUser, query)
	messages := append(append([]Message{}, priorHistory...), userMsg)
	l.persistMessage(memCtx, RoleUser, userMsg.Content)

	// Skill mode: filter tools to allowed set
	nativeActiveRegistry := l.registry
	if _, isPublic := options["public_advisor_mode"]; isPublic {
		nativeActiveRegistry = l.registry.Filter([]string{})
	} else if allowedCSV, ok := options["skill_allowed_tools"]; ok && allowedCSV != "" {
		allowed := strings.Split(allowedCSV, ",")
		nativeActiveRegistry = l.registry.Filter(allowed)
	}
	toolScope := newLiveToolScope(sessionID, nativeActiveRegistry)
	ctx = withLiveToolScope(ctx, toolScope)

	// Get tool definitions — use deferred loading if feature flag enabled
	var tools []ToolDefinition
	var deferredNames []string
	toolScopeVersion := -1
	rebuildToolDefinitions := func() {
		nativeActiveRegistry = toolScope.activeRegistry()
		if l.featureFlags != nil && l.featureFlags.GetBool(FlagDeferredToolsEnabled, false) {
			tools, deferredNames = nativeActiveRegistry.ToToolDefinitionsWithDefer()
		} else {
			tools = nativeActiveRegistry.ToToolDefinitions()
			deferredNames = nil
		}
		toolScopeVersion = toolScope.currentVersion()
	}
	rebuildToolDefinitions()

	// Memory recall — search project + global memories once before the loop
	var relevantMemories []MemoryEntry
	if l.memoryStore != nil {
		if projectID != "" {
			if projMem, err := l.memoryStore.Search(projectID, query, 3); err == nil {
				relevantMemories = append(relevantMemories, projMem...)
			}
		}
		if globalMem, err := l.memoryStore.Search("", query, 3); err == nil {
			relevantMemories = append(relevantMemories, globalMem...)
		}
		if len(relevantMemories) > 0 {
			for _, m := range relevantMemories {
				_ = l.memoryStore.Touch(m.ID)
			}
			l.events.emit(sessionID, Event{Type: "memory_recall", Data: map[string]any{
				"count": len(relevantMemories), "memories": relevantMemories,
			}})
		}
	}

	stepNum := 0
	maxTokensRecoveryCount := 0
	hasAttemptedReactiveCompact := false

	maxSteps := l.effectiveMaxSteps(options)
	for round := 0; round < maxSteps; round++ {
		if toolScope.currentVersion() != toolScopeVersion {
			rebuildToolDefinitions()
		}

		if cancelled, _ := l.store.IsCancelled(sessionID); cancelled {
			_ = l.store.SetFailed(sessionID, "cancelled by user", stepNum)
			return
		}
		if ctx.Err() != nil {
			_ = l.store.SetFailed(sessionID, "execution timed out", stepNum)
			l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
			return
		}

		// --- Context window management ---
		compactAction := l.contextWindowMgr.ShouldCompact()
		switch compactAction {
		case CompactCircuitBreaker:
			slog.Warn("agent: compact circuit breaker, stopping", "session_id", sessionID)
			break
		case CompactAuto, CompactBlocking:
			compacted, result, err := l.contextWindowMgr.RunCompact(ctx, messages)
			if err == nil && result != nil {
				messages = compacted
				l.contextWindowMgr.RecordSuccess()
				l.events.emit(sessionID, Event{Type: "context_compact", Data: map[string]any{
					"strategy":      result.Strategy,
					"before_tokens": result.BeforeTokens,
					"after_tokens":  result.AfterTokens,
				}})
				slog.Info("agent: auto-compact applied",
					"session_id", sessionID, "strategy", result.Strategy,
					"before", result.BeforeTokens, "after", result.AfterTokens)
			} else {
				l.contextWindowMgr.RecordFailure()
			}
		}

		// Also check legacy token budget
		totalInput, totalOutput := l.tokenTracker.TotalTokens()
		budgetAction := l.contextMgr.CheckBudget(totalInput, totalOutput)
		if budgetAction == BudgetCritical {
			slog.Info("agent: token budget critical in native loop, stopping", "session_id", sessionID)
			break
		}

		// --- Build system prompt (dynamic per-round) ---
		promptCtx := &PromptContext{
			ProjectID:        projectID,
			Model:            l.model,
			ToolNames:        nativeActiveRegistry.Names(),
			ToolCount:        nativeActiveRegistry.Len(),
			ContextWindow:    l.contextWindowMgr.EffectiveWindowSize(),
			TotalTokens:      l.tokenTracker.LastContextTokens(),
			RelevantMemories: relevantMemories,
			Options:          options, // W7 P1: per-request toggles
		}
		if cp, ok := options["custom_prompt"]; ok && cp != "" {
			promptCtx.CustomPrompt = cp
		}
		if skillPrompt, ok := options["skill_prompt"]; ok && skillPrompt != "" {
			promptCtx.CustomPrompt = skillPrompt
		}
		// Select prompt builder based on execution mode
		nativePromptBuilder := l.promptBuilder
		if _, isPublicAdvisor := options["public_advisor_mode"]; isPublicAdvisor {
			nativePromptBuilder = NewPublicAdvisorPromptBuilder()
		} else if _, isAdvisor := options["advisor_mode"]; isAdvisor {
			nativePromptBuilder = NewAdvisorPromptBuilder()
		} else if _, isSkill := options["skill_mode"]; isSkill {
			nativePromptBuilder = NewSkillPromptBuilder()
		}
		// Use BuildBlocks for providers that support prompt cache, fall back to Build
		systemPromptBlocks := nativePromptBuilder.BuildBlocks(promptCtx)

		// --- Call LLM ---
		llmStart := time.Now()
		chatReq := ChatCompletionRequest{
			Model:              l.model,
			SystemPromptBlocks: systemPromptBlocks,
			Messages:           messages,
			Tools:              tools,
		}
		// Enable extended thinking based on feature flag
		if l.featureFlags != nil {
			thinkingMode := l.featureFlags.GetString(FlagThinkingMode, "disabled")
			if thinkingMode != "disabled" && thinkingMode != "" {
				chatReq.Thinking = &ThinkingConfig{Mode: ThinkingMode(thinkingMode)}
			}
		}
		result, err := chatLLM.ChatComplete(ctx, chatReq)
		llmDuration := time.Since(llmStart)

		if err != nil {
			metrics.AgentLLMCallsTotal.WithLabelValues("native_loop", "failed").Inc()
			metrics.AgentLLMCallDuration.WithLabelValues("native_loop").Observe(llmDuration.Seconds())

			// --- Reactive compact: retry on prompt_too_long ---
			if isPromptTooLongError(err) && !hasAttemptedReactiveCompact {
				hasAttemptedReactiveCompact = true
				slog.Info("agent: prompt_too_long, attempting reactive compact", "session_id", sessionID)
				compacted, _, compactErr := l.contextWindowMgr.RunCompact(ctx, messages)
				if compactErr == nil {
					messages = compacted
					l.events.emit(sessionID, Event{Type: "reactive_compact", Data: map[string]string{"reason": "prompt_too_long"}})
					continue // retry with compacted messages
				}
			}

			slog.Error("agent: native tool_use LLM call failed", "session_id", sessionID, "round", round, "error", err)
			_ = l.store.SetFailed(sessionID, fmt.Sprintf("LLM call failed at round %d: %v", round, err), stepNum)
			l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
			return
		}

		metrics.AgentLLMCallsTotal.WithLabelValues("native_loop", "success").Inc()
		metrics.AgentLLMCallDuration.WithLabelValues("native_loop").Observe(llmDuration.Seconds())

		// --- Update token tracking ---
		l.tokenTracker.UpdateWithProvider(l.llm.Name(), TokenUsage{
			InputTokens: result.PromptTokens, OutputTokens: result.CompletionTokens,
		})

		// Append assistant message
		assistantMsg := Message{Role: RoleAssistant, Content: result.Content}
		messages = append(messages, assistantMsg)
		l.persistMessage(memCtx, RoleAssistant, result.Content)

		// Emit text for any text content blocks
		if text := ExtractText(result.Content); text != "" {
			l.events.emit(sessionID, Event{Type: "text_delta", Data: map[string]string{"text": text}})
		}

		switch result.StopReason {
		case StopReasonEndTurn:
			finalText := ExtractText(result.Content)
			_ = l.store.SetSuccess(sessionID, finalText, stepNum)
			l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: finalText}})
			l.extractMemoriesAsync(projectID, finalText)
			return

		case StopReasonToolUse:
			toolUses := ExtractToolUses(result.Content)

			// Handle tool_search meta-tool: inject discovered definitions
			if len(deferredNames) > 0 {
				for _, tu := range toolUses {
					if tu.ToolName == "tool_search" {
						var searchArgs map[string]any
						_ = json.Unmarshal(tu.Input, &searchArgs)
						queryStr, _ := searchArgs["query"].(string)
						discovered := l.registry.SearchDeferred(deferredNames, queryStr)
						tools = append(tools, discovered...)
						// Remove discovered from deferred list
						for _, d := range discovered {
							for i, name := range deferredNames {
								if name == d.Name {
									deferredNames = append(deferredNames[:i], deferredNames[i+1:]...)
									break
								}
							}
						}
					}
				}
				// Filter out the tool_search calls — they're meta-tools handled above
				var filtered []ContentBlock
				for _, tu := range toolUses {
					if tu.ToolName != "tool_search" {
						filtered = append(filtered, tu)
					}
				}
				if len(filtered) == 0 {
					// Only tool_search calls — emit search results as text and continue
					continue
				}
				toolUses = filtered
			}

			// --- Partition into concurrent/serial batches ---
			batches := PartitionToolCalls(toolUses, l.registry)
			var allResultBlocks []ContentBlock

			for _, batch := range batches {
				if batch.Concurrent && len(batch.Calls) > 1 {
					blocks := l.executeToolBatchConcurrent(ctx, sessionID, &stepNum, batch.Calls)
					allResultBlocks = append(allResultBlocks, blocks...)
				} else {
					for _, tu := range batch.Calls {
						block := l.executeNativeToolStep(ctx, sessionID, &stepNum, tu)
						allResultBlocks = append(allResultBlocks, block)
					}
				}
			}

			// Per-tool result budget is already applied inside executeNativeToolStepWithNum.
			// The batch-level budget (MaxPerMessageChars) is a secondary check on the
			// aggregate size when many parallel tools return large results.
			totalChars := 0
			for _, b := range allResultBlocks {
				totalChars += len(b.Content)
			}
			if l.resultMgr.limits.MaxPerMessageChars > 0 && totalChars > l.resultMgr.limits.MaxPerMessageChars {
				entries := make([]toolResultEntry, len(allResultBlocks))
				for i, b := range allResultBlocks {
					entries[i] = toolResultEntry{ToolUseID: b.ToolUseIDRef, ToolName: "", Output: b.Content}
				}
				entries = l.resultMgr.ProcessBatch(sessionID, entries)
				for i := range allResultBlocks {
					allResultBlocks[i].Content = entries[i].Output
				}
			}

			messages = append(messages, Message{Role: RoleTool, Content: allResultBlocks})
			l.persistMessage(memCtx, RoleTool, allResultBlocks)

			// Emit tool use summary for frontend display
			var summarySteps []StepCompleteData
			for _, b := range allResultBlocks {
				status := "success"
				if b.IsError {
					status = "failed"
				}
				summarySteps = append(summarySteps, StepCompleteData{
					ToolName: b.ToolUseIDRef, // will show tool_use_id; OK for now
					Status:   status,
				})
			}
			if summary := GenerateToolUseSummary(summarySteps); summary != "" {
				l.events.emit(sessionID, Event{Type: "tool_use_summary", Data: map[string]string{"summary": summary}})
			}

		case StopReasonMaxTokens:
			// --- Auto-continue on max_tokens ---
			maxTokensRecoveryCount++
			if maxTokensRecoveryCount > maxOutputTokensRecoveryLimit {
				slog.Warn("agent: max_tokens recovery limit reached", "session_id", sessionID)
				finalText := ExtractText(result.Content)
				if finalText == "" {
					finalText = "输出已达到最大 token 限制。"
				}
				_ = l.store.SetSuccess(sessionID, finalText, stepNum)
				l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: finalText}})
				return
			}
			slog.Info("agent: max_tokens hit, auto-continuing",
				"session_id", sessionID, "recovery_count", maxTokensRecoveryCount)
			l.events.emit(sessionID, Event{Type: "max_tokens_continue", Data: map[string]any{
				"recovery_count": maxTokensRecoveryCount,
			}})
			// Let the loop continue — messages already contain the partial response
		}
	}

	// Max rounds reached
	finalText := ExtractText(messages[len(messages)-1].Content)
	if finalText == "" {
		finalText = "分析已达到最大步数限制，基于已收集的信息结束。"
	}
	_ = l.store.SetSuccess(sessionID, finalText, stepNum)
	l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: finalText}})
}

// executeNativeToolStep runs a single tool in the native loop and returns a tool_result block.
// It increments *stepNum and uses the new value as the step number.
func (l *AgentLoop) executeNativeToolStep(ctx context.Context, sessionID uuid.UUID, stepNum *int, tu ContentBlock) ContentBlock {
	*stepNum++
	return l.executeNativeToolStepWithNum(ctx, sessionID, *stepNum, tu)
}

// executeNativeToolStepWithNum executes a tool with an explicit step number.
// This is the core implementation shared by serial and concurrent paths.
func (l *AgentLoop) executeNativeToolStepWithNum(ctx context.Context, sessionID uuid.UUID, sn int, tu ContentBlock) ContentBlock {
	l.events.emit(sessionID, Event{Type: "step_start", Data: StepStartData{
		StepNumber: sn, StepType: "act", ToolName: tu.ToolName,
	}})
	l.events.emit(sessionID, Event{Type: "tool_use", Data: map[string]any{
		"tool_use_id": tu.ToolUseID, "tool_name": tu.ToolName,
		"args": json.RawMessage(tu.Input),
	}})

	stepCtx, stepCancel := context.WithTimeout(ctx, l.cfg.StepTimeout)
	defer stepCancel()

	start := time.Now()
	typedResult, output, execErr := l.dispatchTool(stepCtx, tu.ToolName, string(tu.Input))

	// Retry once on transient errors
	if execErr != nil && isTransientError(execErr) {
		slog.Warn("agent: transient tool error, retrying once", "tool", tu.ToolName, "error", execErr)
		retryCtx, retryCancel := context.WithTimeout(ctx, l.cfg.StepTimeout)
		typedResult, output, execErr = l.dispatchTool(retryCtx, tu.ToolName, string(tu.Input))
		retryCancel()
	}

	duration := time.Since(start)
	metrics.AgentToolCallDuration.WithLabelValues(tu.ToolName).Observe(duration.Seconds())

	step := models.AgentStep{
		StepNumber: sn, StepType: "act", ToolName: tu.ToolName,
		ToolInput: string(tu.Input), DurationMs: int(duration.Milliseconds()),
	}

	isError := false
	if execErr != nil {
		output = fmt.Sprintf(`{"error":"%s"}`, truncate(execErr.Error(), 500))
		isError = true
		step.Status = "failed"
		step.ToolOutput = output
		metrics.AgentToolCallsTotal.WithLabelValues(tu.ToolName, "failed").Inc()
		metrics.AgentToolErrorsTotal.WithLabelValues(tu.ToolName).Inc()
	} else {
		// Apply per-tool result budget (persist oversized results to disk)
		output = l.resultMgr.ProcessResult(sessionID, tu.ToolUseID, tu.ToolName, output)
		step.Status = "success"
		step.ToolOutput = output
		metrics.AgentToolCallsTotal.WithLabelValues(tu.ToolName, "success").Inc()
	}

	_ = l.store.RecordStep(sessionID, step)

	emitOutput := truncate(output, 4000) // SSE preview can be larger than old 2000
	l.events.emit(sessionID, Event{Type: "step_complete", Data: StepCompleteData{
		StepNumber: sn, StepType: "act", ToolName: tu.ToolName,
		Status: step.Status, DurationMs: int(duration.Milliseconds()),
		Output: emitOutput,
		Result: typedResult, // typed result for in-process consumers (json:"-"); nil on error
	}})
	l.events.emit(sessionID, Event{Type: "tool_result", Data: map[string]any{
		"tool_use_id": tu.ToolUseID, "result": emitOutput,
		"is_error": isError, "duration_ms": int(duration.Milliseconds()),
	}})

	return ToolResultBlock(tu.ToolUseID, output, isError)
}

// executeToolBatchConcurrent runs multiple concurrency-safe tools in parallel.
// Uses AbortController.SiblingGroup so one tool failure cancels the entire batch.
func (l *AgentLoop) executeToolBatchConcurrent(ctx context.Context, sessionID uuid.UUID, stepNum *int, toolUses []ContentBlock) []ContentBlock {
	results := make([]ContentBlock, len(toolUses))

	type indexedResult struct {
		index int
		block ContentBlock
	}
	ch := make(chan indexedResult, len(toolUses))

	maxParallel := l.cfg.MaxParallel
	if maxParallel <= 0 {
		maxParallel = 3
	}
	sem := make(chan struct{}, maxParallel)

	// Pre-allocate step numbers under the caller's counter so they are
	// sequential and unique. Each goroutine uses a fixed number (no further
	// increment inside executeNativeToolStepWithNum).
	stepNums := make([]int, len(toolUses))
	for i := range toolUses {
		*stepNum++
		stepNums[i] = *stepNum
	}

	// Use SiblingGroup so one tool failure can cancel the batch.
	// The sibling context is derived from the parent context.
	parentAbort := NewAbortController(ctx)
	siblingAbort, cancelSiblings := parentAbort.SiblingGroup()
	defer cancelSiblings()

	for i, tu := range toolUses {
		i, tu := i, tu
		sn := stepNums[i]
		go func() {
			sem <- struct{}{}
			defer func() { <-sem }()
			block := l.executeNativeToolStepWithNum(siblingAbort.Context(), sessionID, sn, tu)
			// If a tool failed and it's not read-only, cancel siblings
			if block.IsError {
				if tool, ok := l.registry.Get(tu.ToolName); ok && !tool.IsReadOnly() {
					cancelSiblings()
				}
			}
			ch <- indexedResult{index: i, block: block}
		}()
	}

	for range toolUses {
		res := <-ch
		results[res.index] = res.block
	}
	return results
}

// dispatchTool executes a tool, preferring the registry-based dispatcher
// (which applies middleware + validation) and falling back to the legacy executor.
func (l *AgentLoop) dispatchTool(ctx context.Context, toolName, argsJSON string) (any, string, error) {
	if scope, ok := liveToolScopeFromContext(ctx); ok && !scope.allows(toolName) {
		return nil, "", fmt.Errorf("tool %q not allowed after use_skill scope narrowing", toolName)
	}

	// Run pre-tool hooks (deny hook can block execution)
	if l.hookMgr != nil && l.hookMgr.HasHooks() {
		var args map[string]any
		_ = json.Unmarshal([]byte(argsJSON), &args)
		if err := l.hookMgr.RunHooks(HookPreToolUse, HookContext{
			ToolName: toolName,
			Input:    args,
		}); err != nil {
			return nil, "", err
		}
	}

	// Safety classifier + permission check
	if l.safetyClassifier != nil {
		var args map[string]any
		_ = json.Unmarshal([]byte(argsJSON), &args)
		var tool Tool
		if l.registry != nil {
			tool, _ = l.registry.Get(toolName)
		}
		result := l.safetyClassifier.ClassifyWithReason(toolName, tool, args)
		if result.Blocked {
			return nil, "", fmt.Errorf("safety: tool %s blocked — %s", toolName, result.Reason)
		}
	}

	// Per-Tool LLM routing: inject provider if tool is LLM-aware
	if l.providerRegistry != nil && l.registry != nil {
		if tool, ok := l.registry.Get(toolName); ok {
			if llmTool, ok := tool.(LLMAwareTool); ok {
				if entry, err := l.providerRegistry.ForTool(toolName); err == nil {
					llmTool.SetLLMProvider(entry.Provider, entry.Model)
				}
			}
		}
	}

	var output string
	var execErr error
	// typed carries the concrete tool result (e.g. []neo4jclient.PackageSummary,
	// *rag.HybridRetrieveResult) for in-process consumers like the QA panel builder.
	// It rides StepCompleteData.Result (json:"-"), leaving the SSE wire unchanged.
	var typed any

	// Try dispatcher path (registry-based, with middleware)
	if l.dispatcher != nil {
		if _, ok := l.registry.Get(toolName); ok {
			var args map[string]any
			if err := json.Unmarshal([]byte(argsJSON), &args); err != nil {
				return nil, "", fmt.Errorf("invalid tool args JSON: %w", err)
			}
			result, err := l.dispatcher.Dispatch(ctx, toolName, args)
			if err != nil {
				execErr = err
			} else {
				typed = result
				switch v := result.(type) {
				case string:
					output = v
				default:
					jsonBytes, jsonErr := json.Marshal(v)
					if jsonErr != nil {
						output = fmt.Sprintf("%v", v)
					} else {
						output = string(jsonBytes)
					}
				}
			}
			goto postHooks
		}
	}

	// Fallback to legacy executor — prefer the typed variant so in-process
	// consumers (QA panels) get the concrete result; wire output is identical.
	if te, ok := l.executor.(TypedToolExecutor); ok {
		typed, output, execErr = te.ExecuteTyped(ctx, toolName, argsJSON)
	} else {
		output, execErr = l.executor.Execute(ctx, toolName, argsJSON)
	}

postHooks:
	// Run post-tool hooks
	if l.hookMgr != nil && l.hookMgr.HasHooks() {
		l.hookMgr.RunHooks(HookPostToolUse, HookContext{
			ToolName:   toolName,
			Output:     output,
			ResultSize: len(output),
			IsError:    execErr != nil,
		})
	}

	return typed, output, execErr
}

// isPromptTooLongError checks if an LLM error indicates the context is too large.
func isPromptTooLongError(err error) bool {
	msg := err.Error()
	return strings.Contains(msg, "prompt_too_long") ||
		strings.Contains(msg, "prompt is too long") ||
		strings.Contains(msg, "context_length_exceeded") ||
		strings.Contains(msg, "maximum context length")
}

// runPlannerBased is the legacy Planner-based ReAct loop.
// It delegates to the existing executeFreeForm logic in engine.go.
// This is a thin wrapper that keeps the same behavior as before.
func (l *AgentLoop) runPlannerBased(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string) {
	maxSteps := l.effectiveMaxSteps(options)
	var history []stepRecord
	availableTools := l.executor.ListToolInfos()
	if _, isPublicAdvisor := options["public_advisor_mode"]; isPublicAdvisor {
		availableTools = nil
	}
	stepNum := 0
	var totalPromptTokens, totalCompletionTokens int

	// Load relay context if this is a continuation session
	var relayContext string
	if sess, err := l.store.GetSession(sessionID); err == nil {
		relayContext = BuildRelayContext(sess)
	}

	for round := 0; round < maxSteps; round++ {
		if cancelled, _ := l.store.IsCancelled(sessionID); cancelled {
			_ = l.store.SetFailed(sessionID, "cancelled by user", stepNum)
			return
		}

		if ctx.Err() != nil {
			_ = l.store.SetFailed(sessionID, "execution timed out", stepNum)
			l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
			return
		}

		budgetAction := l.contextMgr.CheckBudget(totalPromptTokens, totalCompletionTokens)
		if budgetAction == BudgetCritical {
			slog.Info("agent: token budget critical, forcing synthesis", "session_id", sessionID)
			break
		}

		budgetHint := l.contextMgr.FormatBudgetHint(budgetAction, totalPromptTokens, totalCompletionTokens)

		action, err := l.planner.PlanNext(ctx, projectID, query, history, availableTools, maxSteps, PlanNextOptions{
			ContextMgr:   l.contextMgr,
			BudgetHint:   budgetHint,
			RelayContext: relayContext,
		})
		if err != nil {
			slog.Error("agent: planner failed", "session_id", sessionID, "round", round, "error", err)
			_ = l.store.SetFailed(sessionID, fmt.Sprintf("planner failed at round %d: %v", round, err), stepNum)
			return
		}

		stepNum++
		_ = l.store.RecordStep(sessionID, models.AgentStep{
			StepNumber: stepNum,
			StepType:   "reason",
			Reasoning:  action.Reasoning,
			Status:     "success",
		})

		if action.Done {
			report, err := l.synthesizer.Synthesize(ctx, query, history, "")
			if err != nil {
				_ = l.store.SetFailed(sessionID, fmt.Sprintf("synthesis failed: %v", err), stepNum)
				l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
				return
			}
			_ = l.store.SetSuccess(sessionID, report, stepNum)
			l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
			return
		}

		// Think step
		if action.Think != "" {
			stepNum++
			_ = l.store.RecordStep(sessionID, models.AgentStep{
				StepNumber: stepNum,
				StepType:   "think",
				Reasoning:  action.Think,
				Status:     "success",
			})
			l.events.emit(sessionID, Event{Type: "step_complete", Data: StepCompleteData{
				StepNumber: stepNum, StepType: "think", Status: "success",
				Output: truncate(action.Think, 2000),
			}})
			history = append(history, stepRecord{
				Number: stepNum, ToolName: "(think)", Status: "success", Output: action.Think,
			})
			round--
			continue
		}

		// Parallel tool calls
		if len(action.Parallel) > 0 {
			records := l.executeParallelToolsPB(ctx, sessionID, &stepNum, action.Parallel, action.Reasoning)
			history = append(history, records...)
			continue
		}

		// search_tools meta-tool
		if action.ToolName == "search_tools" {
			stepNum++
			var queryStr string
			if len(action.ToolArgs) > 0 {
				var argsMap map[string]any
				if json.Unmarshal(action.ToolArgs, &argsMap) == nil {
					queryStr, _ = argsMap["query"].(string)
				}
			}
			output := l.contextMgr.SearchTools(availableTools, queryStr)
			_ = l.store.RecordStep(sessionID, models.AgentStep{
				StepNumber: stepNum, StepType: "act", ToolName: "search_tools",
				ToolInput: string(action.ToolArgs), ToolOutput: output,
				Reasoning: action.Reasoning, Status: "success",
			})
			history = append(history, stepRecord{
				Number: stepNum, ToolName: "search_tools", Status: "success", Output: output,
			})
			continue
		}

		// Single tool execution
		stepNum++
		argsJSON := string(action.ToolArgs)
		record := l.executeToolStepPB(ctx, sessionID, stepNum, action.ToolName, argsJSON, action.Reasoning)
		history = append(history, record)
	}

	// Max rounds — synthesize
	report, err := l.synthesizer.Synthesize(ctx, query, history, "")
	if err != nil {
		_ = l.store.SetFailed(sessionID, fmt.Sprintf("synthesis failed after max steps: %v", err), stepNum)
		l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
		return
	}
	_ = l.store.SetSuccess(sessionID, report, stepNum)
	l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
}

// executeToolStepPB runs a single tool step for Planner-Based mode.
func (l *AgentLoop) executeToolStepPB(ctx context.Context, sessionID uuid.UUID, stepNum int, toolName, argsJSON, reasoning string) stepRecord {
	l.events.emit(sessionID, Event{Type: "step_start", Data: StepStartData{
		StepNumber: stepNum, StepType: "act", ToolName: toolName, Reasoning: reasoning,
	}})

	stepCtx, stepCancel := context.WithTimeout(ctx, l.cfg.StepTimeout)
	defer stepCancel()

	start := time.Now()
	output, err := l.executor.Execute(stepCtx, toolName, argsJSON)

	if err != nil && isTransientError(err) {
		slog.Warn("agent: transient tool error, retrying once", "tool", toolName, "error", err)
		retryCtx, retryCancel := context.WithTimeout(ctx, l.cfg.StepTimeout)
		output, err = l.executor.Execute(retryCtx, toolName, argsJSON)
		retryCancel()
	}

	duration := time.Since(start)
	metrics.AgentToolCallDuration.WithLabelValues(toolName).Observe(duration.Seconds())

	record := stepRecord{Number: stepNum, ToolName: toolName}
	step := models.AgentStep{
		StepNumber: stepNum, StepType: "act", ToolName: toolName,
		ToolInput: argsJSON, Reasoning: reasoning,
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

	_ = l.store.RecordStep(sessionID, step)
	l.events.emit(sessionID, Event{Type: "step_complete", Data: StepCompleteData{
		StepNumber: stepNum, StepType: "act", ToolName: toolName,
		Status: record.Status, DurationMs: int(duration.Milliseconds()),
		Output: truncate(record.Output, 2000),
	}})

	return record
}

// executeParallelToolsPB runs multiple tools concurrently in Planner-Based mode.
func (l *AgentLoop) executeParallelToolsPB(ctx context.Context, sessionID uuid.UUID, stepNum *int, calls []toolCall, reasoning string) []stepRecord {
	records := make([]stepRecord, len(calls))

	type result struct {
		index  int
		record stepRecord
	}
	ch := make(chan result, len(calls))

	for i, call := range calls {
		i, call := i, call
		*stepNum++
		sn := *stepNum
		go func() {
			r := l.executeToolStepPB(ctx, sessionID, sn, call.ToolName, string(call.ToolArgs), reasoning)
			ch <- result{index: i, record: r}
		}()
	}

	for range calls {
		res := <-ch
		records[res.index] = res.record
	}

	return records
}

// buildNativeSystemPrompt is kept for backward compatibility.
// New code uses l.promptBuilder.Build() directly.
func (l *AgentLoop) buildNativeSystemPrompt(projectID string) string {
	return l.promptBuilder.Build(&PromptContext{
		ProjectID: projectID,
		Model:     l.model,
		ToolNames: l.registry.Names(),
		ToolCount: l.registry.Len(),
	})
}

// extractMemoriesAsync asynchronously extracts memorable findings from a session result
// and saves them to the memory store. Runs in a goroutine to not block the response.
func (l *AgentLoop) extractMemoriesAsync(projectID, result string) {
	if l.memoryStore == nil || result == "" || len(result) < 100 {
		return
	}

	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()

		prompt := fmt.Sprintf(`从以下分析报告中提取值得长期记住的关键发现（最多3条）。
每条发现用 JSON 格式返回：[{"title":"简短标题","content":"发现内容","type":"project_insight"}]
type 可选值：project_insight（项目级洞察）、analysis_pattern（分析模式）、entity_note（实体备注）。
如果没有值得记住的发现，返回空数组 []。
只返回 JSON，不要其他文字。

报告内容：
%s`, truncate(result, 3000))

		resp, err := l.llm.Complete(ctx, CompletionRequest{
			Model:        l.model,
			SystemPrompt: "你是一个信息提取助手，从分析报告中提取关键发现。",
			UserPrompt:   prompt,
		})
		if err != nil {
			slog.Warn("agent: memory extraction failed", "error", err)
			return
		}

		var entries []struct {
			Title   string `json:"title"`
			Content string `json:"content"`
			Type    string `json:"type"`
		}
		if err := json.Unmarshal([]byte(resp.Content), &entries); err != nil {
			// Try to extract JSON from markdown code block
			content := strings.TrimSpace(resp.Content)
			content = strings.TrimPrefix(content, "```json")
			content = strings.TrimPrefix(content, "```")
			content = strings.TrimSuffix(content, "```")
			content = strings.TrimSpace(content)
			if err := json.Unmarshal([]byte(content), &entries); err != nil {
				slog.Warn("agent: memory extraction parse failed", "error", err)
				return
			}
		}

		now := time.Now()
		for _, e := range entries {
			if e.Title == "" || e.Content == "" {
				continue
			}
			memType := MemoryProjectInsight
			switch e.Type {
			case "analysis_pattern":
				memType = MemoryAnalysisPattern
			case "entity_note":
				memType = MemoryEntityNote
			}
			if err := l.memoryStore.Save(MemoryEntry{
				ID:        uuid.New().String(),
				Type:      memType,
				Title:     e.Title,
				Content:   e.Content,
				ProjectID: projectID,
				CreatedAt: now,
				LastUsed:  now,
			}); err != nil {
				slog.Warn("agent: memory save failed", "title", e.Title, "error", err)
			}
		}
		if len(entries) > 0 {
			slog.Info("agent: extracted memories", "count", len(entries), "project", projectID)
		}
	}()
}
