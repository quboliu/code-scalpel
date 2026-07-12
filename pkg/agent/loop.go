package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// maxOutputTokensRecoveryLimit is how many times we auto-continue
// when the LLM hits its output token limit mid-generation.
const maxOutputTokensRecoveryLimit = 3

const defaultAgentContextWindow = 200_000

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
// It uses the LLM's native tool_use: streaming producers (StreamingChatCompletionProvider)
// take precedence; batch producers (ChatCompletionProvider) are used otherwise.
// Providers that support neither are rejected at registration time.
type AgentLoop struct {
	llm        CompletionProvider
	model      string
	registry   *ToolRegistry
	executor   ToolExecutor // Fallback executor for unregistered tools
	contextMgr ContextManager
	events     *broadcaster
	store      *SessionStore
	cfg        config.AgentConfig

	// P0/P1 enhancements
	promptBuilder              *SystemPromptBuilder
	tokenTracker               *TokenTracker
	dispatcher                 *ToolDispatcher   // registry-based dispatch with middleware
	blockProjectScopedFallback bool              // project-scoped tools must use dispatcher when access middleware is active
	featureFlags               *FeatureFlags     // runtime feature switches (set by Engine)
	hookMgr                    *HookManager      // runtime hooks (set by Engine)
	memoryStore                MemoryStore       // optional file-based memory (set by Engine)
	safetyClassifier           *SafetyClassifier // tool risk classification (set by Engine)
	permissionStore            *PermissionStore  // user permission checks (set by Engine)
	providerRegistry           *ProviderRegistry // multi-LLM provider registry (set by Engine)

	// The store reference remains only for surface read adapters. ContextSession
	// owns trajectory loading, recording, projection, and compaction writes.
	convStore *ConversationStore
}

// SetContextManager installs the Adapter used for future runs.
func (l *AgentLoop) SetContextManager(manager ContextManager) {
	if manager != nil {
		l.contextMgr = manager
	}
}

// SetConversationStore exposes the unified store to surface read adapters. Run
// writes go through ContextSession rather than this reference.
func (l *AgentLoop) SetConversationStore(store *ConversationStore) {
	l.convStore = store
}

// NewAgentLoop creates a new agent loop.
func NewAgentLoop(
	llm CompletionProvider,
	model string,
	registry *ToolRegistry,
	executor ToolExecutor,
	store *SessionStore,
	events *broadcaster,
	contextMgr ContextManager,
	cfg config.AgentConfig,
) *AgentLoop {
	tokenTracker := NewTokenTracker()
	if contextMgr == nil {
		contextMgr = NewContextManager(cfg.TokenBudget)
	}

	// Build dispatcher with cross-cutting middleware
	dispatcher := NewToolDispatcher(registry)
	dispatcher.Use(&LoggingMiddleware{})
	// HookMiddleware is added per-session in runNativeToolUse (needs SessionID)

	return &AgentLoop{
		llm:           llm,
		model:         model,
		registry:      registry,
		executor:      executor,
		contextMgr:    contextMgr,
		events:        events,
		store:         store,
		cfg:           cfg,
		promptBuilder: NewSystemPromptBuilder(),
		tokenTracker:  tokenTracker,
		dispatcher:    dispatcher,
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
// Auto-selects the best execution mode: streaming tool_use > batch tool_use.
// Providers that support neither are rejected at registration time; if somehow
// a non-tool_use provider is passed, the session fails with a clear error.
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
	l.RunFreeFormWithImages(ctx, sessionID, projectID, query, nil, options)
}

func (l *AgentLoop) RunFreeFormWithImages(ctx context.Context, sessionID uuid.UUID, projectID string, query string, images []generationruntime.ImagePart, options map[string]string) {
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
	// For DrawChat, the selected engine is a server-side conversation
	// invariant. Seed it into ctx once here so both dispatcher and legacy
	// executor paths pass the same trusted value to diagram tools.
	if options["surface"] == "draw" {
		ctx = WithDrawEngine(ctx, options["engine"])
	}
	// Native tool-use: one deep loop body (runNativeLoop), with the streaming vs
	// batch difference isolated behind the roundProducer seam. Production providers
	// (DeepSeek, Anthropic) stream, so streamingProducer is the live path;
	// batchProducer covers tool_use-capable-but-non-streaming providers.
	switch {
	case l.SupportsStreaming():
		l.runNativeLoopWithImages(ctx, &streamingProducer{l: l}, sessionID, projectID, query, images, options)
	case l.SupportsNativeToolUse():
		l.runNativeLoopWithImages(ctx, &batchProducer{l: l}, sessionID, projectID, query, images, options)
	default:
		// Provider does not support tool_use. This should not happen after enforcement
		// at registration time (provider_registry.go). Fail the session with a clear,
		// actionable error — never silently degrade.
		errMsg := fmt.Sprintf("provider %q 不支持 tool_use，已不受支持；请配置支持 native tool_use 的 LLM provider（如 Claude、DeepSeek）", l.llm.Name())
		slog.Error("agent: provider does not support tool_use, rejecting session",
			"session_id", sessionID, "provider", l.llm.Name())
		_ = l.store.SetFailed(sessionID, errMsg, 0)
		l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: errMsg}})
	}
}

func conversationRefFromOptions(runID uuid.UUID, options map[string]string) ConversationRef {
	ref := ConversationRef{
		RunID:       runID,
		Surface:     options["surface"],
		AgentID:     options["agent_id"],
		IsSidechain: options["is_sidechain"] == "true",
	}
	if ref.Surface == "" {
		ref.Surface = "cody"
	}
	if parsed, err := uuid.Parse(options["conversation_id"]); err == nil {
		ref.ConversationID = &parsed
	}
	if parsed, err := uuid.Parse(options["user_id"]); err == nil {
		ref.UserID = &parsed
	}
	if parsed, err := uuid.Parse(options["entity_id"]); err == nil {
		ref.EntityID = &parsed
	}
	return ref
}

func (l *AgentLoop) effectiveContextLimit() int {
	limit := l.cfg.ContextWindowSize
	if l.providerRegistry != nil {
		if entry, err := l.providerRegistry.ForComponent(ComponentLoop); err == nil && entry.ContextWindowSize > 0 {
			limit = entry.ContextWindowSize
		}
	}
	if limit <= 0 {
		limit = defaultAgentContextWindow
	}
	return limit
}

func refetchableToolNames(registry *ToolRegistry) map[string]bool {
	if registry == nil {
		return nil
	}
	out := make(map[string]bool)
	for _, name := range registry.Names() {
		retention, ok := registry.ResultPromptRetention(name)
		if ok && retention == ToolResultPromptRetentionRefetchable {
			out[name] = true
		}
	}
	return out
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
	for i := range history {
		m := history[i]
		sb.WriteString("[")
		sb.WriteString(string(m.Role))
		sb.WriteString("] ")
		for j := range m.Content {
			b := m.Content[j]
			switch b.Type {
			case "text":
				sb.WriteString(b.Text)
			case "tool_use":
				fmt.Fprintf(&sb, "(调用工具 %s 参数 %s)", b.ToolName, truncate(string(b.Input), 500))
			case "tool_result":
				fmt.Fprintf(&sb, "(工具结果 %s)", truncate(b.Content, 800))
			case "compact_boundary":
				sb.WriteString(b.Text)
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

// executeNativeToolStep runs a single tool in the native loop and returns a tool_result block.
// It increments *stepNum and uses the new value as the step number.
func (l *AgentLoop) executeNativeToolStep(ctx context.Context, sessionID uuid.UUID, stepNum *int, tu ContentBlock) ContentBlock {
	*stepNum++
	return l.executeNativeToolStepWithNum(ctx, sessionID, *stepNum, tu)
}

// executeNativeToolStepWithNum executes a tool with an explicit step number.
// This is the core implementation shared by serial and concurrent paths.
// stepTimeoutFor returns the per-step budget for a tool. Generation-category
// tools run an inner LLM call that physically needs minutes; everything else
// keeps the uniform StepTimeout. Never returns less than StepTimeout.
func (l *AgentLoop) stepTimeoutFor(toolName string) time.Duration {
	if l.isGenerationTool(toolName) && l.cfg.GenerationStepTimeout > l.cfg.StepTimeout {
		return l.cfg.GenerationStepTimeout
	}
	return l.cfg.StepTimeout
}

// isGenerationTool reports whether the named tool is generation-category
// (inner LLM call: generate/modify_diagram_source, explain_diagram …).
func (l *AgentLoop) isGenerationTool(toolName string) bool {
	if l.registry == nil {
		return false
	}
	tool, ok := l.registry.Get(toolName)
	return ok && tool.Category() == ToolCategoryGeneration
}

// recoveryGuidance renders the failure-protocol text appended to an error
// observation. It answers「哪条假设错了、接下来允许/禁止做什么」——没有它，
// 模型对 context deadline exceeded 的合理归因就是「意图太长/图太复杂/该换
// 引擎」，全是错的（真实事故 aa1f9a90 步骤 3-7）。工具错误里已自带
// 【恢复指引】的（如引擎锁）不重复注入。
func recoveryGuidance(err error, generationTool bool) string {
	if err == nil {
		return ""
	}
	if strings.Contains(err.Error(), "【恢复指引】") {
		return ""
	}
	msg := strings.ToLower(err.Error())
	switch {
	case strings.Contains(msg, "deadline") || strings.Contains(msg, "timed out") || strings.Contains(msg, "timeout"):
		if generationTool {
			return "【恢复指引】生成超时是系统时间预算问题，与 intent 的长度、图的复杂度无关。禁止：缩短/简化/精简 intent 重试、改用其它引擎、拆成多步降级。允许：用完全相同的参数原样重试一次。若这已是该工具第二次失败：立即停手，用一两句话向用户如实报告「生成超时」，等待用户指示。"
		}
		return "【恢复指引】该工具调用超时。允许用相同参数原样重试一次；再失败就停手向用户报告，不要换参数猜测。"
	case strings.Contains(msg, "connection re") || strings.Contains(msg, "connection failed") || strings.Contains(msg, "unexpected eof") || strings.Contains(msg, "i/o timeout"):
		return "【恢复指引】网络瞬断，不是参数问题。允许用相同参数原样重试一次；再失败就停手向用户报告网络异常。"
	}
	return ""
}

func (l *AgentLoop) executeNativeToolStepWithNum(ctx context.Context, sessionID uuid.UUID, sn int, tu ContentBlock) ContentBlock {
	l.events.emit(sessionID, Event{Type: "step_start", Data: StepStartData{
		StepNumber: sn, StepType: "act", ToolName: tu.ToolName,
	}})
	l.events.emit(sessionID, Event{Type: "tool_use", Data: map[string]any{
		"tool_use_id": tu.ToolUseID, "tool_name": tu.ToolName,
		"args": json.RawMessage(tu.Input),
	}})

	stepCtx, stepCancel := context.WithTimeout(ctx, l.stepTimeoutFor(tu.ToolName))
	defer stepCancel()

	start := time.Now()
	typedResult, output, execErr := l.dispatchTool(stepCtx, tu.ToolName, string(tu.Input))

	// Retry once on transient errors — EXCEPT generation-category tools: their
	// timeout is a budget exhaustion that will reproduce identically, so an
	// automatic replay just burns double the budget（真实事故 aa1f9a90 每次失败
	// 步骤都烧了 2×60s）。生成类失败交还模型按失败协议决策。
	if execErr != nil && isTransientError(execErr) && !l.isGenerationTool(tu.ToolName) {
		slog.Warn("agent: transient tool error, retrying once", "tool", tu.ToolName, "error", execErr)
		retryCtx, retryCancel := context.WithTimeout(ctx, l.stepTimeoutFor(tu.ToolName))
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
		// observation 是提示词工程的一部分：错误文本要回答「哪条假设错了、
		// 接下来允许/禁止做什么」，而不是只留一句裸 context deadline exceeded
		// 让模型瞎自救（缩水意图 / 换引擎 / 拆步降级）。截断上限 2000 保留
		// 渲染校验器的完整诊断。
		msg := truncate(execErr.Error(), 2000)
		if guidance := recoveryGuidance(execErr, l.isGenerationTool(tu.ToolName)); guidance != "" {
			msg += "\n" + guidance
		}
		output = fmt.Sprintf(`{"error":%q}`, msg)
		isError = true
		step.Status = "failed"
		step.ToolOutput = output
		metrics.AgentToolCallsTotal.WithLabelValues(tu.ToolName, "failed").Inc()
		metrics.AgentToolErrorsTotal.WithLabelValues(tu.ToolName).Inc()
	} else {
		step.Status = "success"
		step.ToolOutput = output
		metrics.AgentToolCallsTotal.WithLabelValues(tu.ToolName, "success").Inc()
	}

	_ = l.store.RecordStep(sessionID, step)

	// Tool-result events are SSE previews, but some tools (e.g. the diagram-source
	// generators) carry a payload a downstream consumer must read IN FULL — honor
	// their ToolWithResultLimit so the source isn't clipped below usefulness.
	emitLimit := 4000
	if l.registry != nil {
		if tool, ok := l.registry.Get(tu.ToolName); ok {
			if rl, ok := tool.(ToolWithResultLimit); ok && rl.MaxResultSizeChars() > emitLimit {
				emitLimit = rl.MaxResultSizeChars()
			}
		}
	}
	emitOutput := truncate(output, emitLimit)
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

	for i := range toolUses {
		i, tu := i, toolUses[i]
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
	if l.blockProjectScopedFallback {
		var args map[string]any
		if err := json.Unmarshal([]byte(argsJSON), &args); err != nil {
			return nil, "", fmt.Errorf("invalid tool args JSON: %w", err)
		}
		if _, ok := projectIDFromArgs(args); ok {
			return nil, "", fmt.Errorf("project-scoped tool %q is not registered; refusing legacy fallback", toolName)
		}
	}
	if te, ok := l.executor.(TypedToolExecutor); ok {
		typed, output, execErr = te.ExecuteTyped(ctx, toolName, argsJSON)
	} else {
		output, execErr = l.executor.Execute(ctx, toolName, argsJSON)
	}

postHooks:
	// Run post-tool hooks
	if l.hookMgr != nil && l.hookMgr.HasHooks() {
		if hookErr := l.hookMgr.RunHooks(HookPostToolUse, HookContext{
			ToolName:   toolName,
			Output:     output,
			ResultSize: len(output),
			IsError:    execErr != nil,
		}); hookErr != nil && execErr == nil {
			execErr = hookErr
			output = strings.TrimSpace(output + "\n" + hookErr.Error())
		}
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

// extractMemoriesAsync asynchronously extracts memorable findings from a session result
// and saves them to the memory store. Runs in a goroutine to not block the response.
func (l *AgentLoop) extractMemoriesAsync(ctx context.Context, projectID, result string) {
	if l.memoryStore == nil || result == "" || len(result) < 100 {
		return
	}
	ownerID, ok := memoryOwnerFromContext(ctx)
	if !ok {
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
			if err := l.memoryStore.Save(ctx, ownerID, MemoryEntry{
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
