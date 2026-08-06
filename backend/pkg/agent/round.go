package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"

	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// llmCallMetricKind is the single metric label for native-loop LLM calls. It
// replaces the former split between "native_stream" and "native_loop": after the
// streaming/batch consolidation both paths run the same loop body, so the call
// kind is no longer a meaningful dimension. The streaming vs batch distinction is
// the roundProducer adapter, not a separate loop.
const llmCallMetricKind = "native"

// roundResult is the output of one assistant turn produced across the
// roundProducer seam — the FULL assistant content (text + every tool_use block),
// the stop reason, and this round's token usage. Tool execution is NOT part of a
// round: it happens in the shared loop body (runNativeLoop) after Produce returns.
type roundResult struct {
	Content    []ContentBlock
	StopReason StopReason
	Usage      TokenUsage
}

// roundProducer produces a single assistant turn for the native tool-use loop.
// It is the one internal seam of the deepened native loop:
//   - streamingProducer opens a stream, forwards text_delta/thinking_delta/
//     tool_use_start to the broadcaster as a side effect while assembling, and
//     returns the complete assistant turn once the stream ends.
//   - batchProducer performs a single ChatComplete and emits the assistant text
//     as one text_delta on success.
//
// Both own all "generation phase" events; the loop body owns the "tool phase"
// (step_start/tool_use/step_complete/tool_result) — see runNativeLoop. Tests
// inject a scripted producer to drive the loop body deterministically without an
// LLM, since the loop body is provider-agnostic by design.
type roundProducer interface {
	Produce(ctx context.Context, sessionID uuid.UUID, req ChatCompletionRequest) (roundResult, error)
}

// batchProducer is the non-streaming adapter (provider supports tool_use but not
// streaming function calling). Today no production provider takes this path —
// DeepSeek and Anthropic both stream — but it remains a legitimate adapter and is
// the closest-to-deterministic surface for adapter-level tests.
type batchProducer struct {
	l *AgentLoop
}

func (p *batchProducer) Produce(ctx context.Context, sessionID uuid.UUID, req ChatCompletionRequest) (roundResult, error) {
	chatLLM := p.l.llm.(ChatCompletionProvider)

	start := time.Now()
	res, err := chatLLM.ChatComplete(ctx, req)
	dur := time.Since(start)
	if err != nil {
		metrics.AgentLLMCallsTotal.WithLabelValues(llmCallMetricKind, "failed").Inc()
		metrics.AgentLLMCallDuration.WithLabelValues(llmCallMetricKind).Observe(dur.Seconds())
		return roundResult{}, err
	}
	metrics.AgentLLMCallsTotal.WithLabelValues(llmCallMetricKind, "success").Inc()
	metrics.AgentLLMCallDuration.WithLabelValues(llmCallMetricKind).Observe(dur.Seconds())

	// Generation-phase text event: the batch path has no incremental deltas, so it
	// emits the assistant text once here (the streaming path already streamed it).
	if text := ExtractText(res.Content); text != "" {
		p.l.events.emit(sessionID, Event{Type: "text_delta", Data: map[string]string{"text": text}})
	}

	return roundResult{
		Content:    res.Content,
		StopReason: res.StopReason,
		Usage:      TokenUsage{InputTokens: res.PromptTokens, OutputTokens: res.CompletionTokens},
	}, nil
}

// streamingProducer is the streaming adapter — the production path. It forwards
// fine-grained deltas to the frontend while assembling the full assistant turn,
// but it does NOT execute tools (that moved to the shared loop body so the correct
// PartitionToolCalls concurrency-safety grouping applies to streaming too).
type streamingProducer struct {
	l *AgentLoop
}

func (p *streamingProducer) Produce(ctx context.Context, sessionID uuid.UUID, req ChatCompletionRequest) (roundResult, error) {
	streamLLM := p.l.llm.(StreamingChatCompletionProvider)

	start := time.Now()
	eventCh, err := streamLLM.ChatCompleteStream(ctx, req)
	if err != nil {
		metrics.AgentLLMCallsTotal.WithLabelValues(llmCallMetricKind, "failed").Inc()
		metrics.AgentLLMCallDuration.WithLabelValues(llmCallMetricKind).Observe(time.Since(start).Seconds())
		return roundResult{}, err
	}

	assembler := NewStreamAssembler()
	var streamErr error
	for event := range eventCh {
		switch event.Type {
		case "error":
			slog.Error("agent: stream error", "session_id", sessionID, "error", event.Error)
			streamErr = event.Error
			if streamErr == nil {
				streamErr = fmt.Errorf("stream error")
			}
		case "text_delta":
			p.l.events.emit(sessionID, Event{Type: "text_delta", Data: map[string]string{"text": event.Text}})
		case "thinking_delta":
			p.l.events.emit(sessionID, Event{Type: "thinking_delta", Data: map[string]string{"text": event.Text}})
		case "tool_use_start":
			p.l.events.emit(sessionID, Event{Type: "tool_use_start", Data: map[string]any{
				"tool_use_id": event.ToolUseID, "tool_name": event.ToolName,
			}})
		}
		assembler.Feed(event)
	}
	dur := time.Since(start)

	// A stream error returns to the loop body so it can run the same reactive
	// compaction / fail handling as the batch path (the pre-consolidation
	// streaming loop silently swallowed stream errors and continued with partial
	// content — that is intentionally fixed here).
	if streamErr != nil {
		metrics.AgentLLMCallsTotal.WithLabelValues(llmCallMetricKind, "failed").Inc()
		metrics.AgentLLMCallDuration.WithLabelValues(llmCallMetricKind).Observe(dur.Seconds())
		return roundResult{}, streamErr
	}
	metrics.AgentLLMCallsTotal.WithLabelValues(llmCallMetricKind, "success").Inc()
	metrics.AgentLLMCallDuration.WithLabelValues(llmCallMetricKind).Observe(dur.Seconds())

	res := assembler.Result()
	return roundResult{
		Content:    res.Content,
		StopReason: res.StopReason,
		Usage:      TokenUsage{InputTokens: res.PromptTokens, OutputTokens: res.CompletionTokens},
	}, nil
}

// runNativeLoop is the single, deep native tool-use loop body. It owns every
// concern shared by the streaming and batch paths — conversation memory, tool
// scope, memory recall, the per-round context-window management, system-prompt
// construction, deferred-tool / tool_search handling, the stop-reason state
// machine, PartitionToolCalls-based tool execution with per-tool and batch result
// budgets, tool_use_summary, and max_tokens recovery. The only thing it delegates
// across the roundProducer seam is "produce one assistant turn".
//
// This replaces the former runStreamingNativeToolUse + runNativeToolUse pair: a
// streamingProducer or batchProducer is selected in RunFreeForm by provider
// capability, and both run this body. Tests pass a scripted producer.
func (l *AgentLoop) runNativeLoop(ctx context.Context, producer roundProducer, sessionID uuid.UUID, projectID string, query string, options map[string]string) {
	l.runNativeLoopWithImages(ctx, producer, sessionID, projectID, query, nil, options)
}

func (l *AgentLoop) failNativeRun(sessionID uuid.UUID, stepNum int, operation string, err error) {
	message := fmt.Sprintf("%s: %v", operation, err)
	slog.Error("agent: native loop failed", "session_id", sessionID, "operation", operation, "error", err)
	_ = l.store.SetFailed(sessionID, message, stepNum)
	l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: message}})
}

func (l *AgentLoop) runNativeLoopWithImages(ctx context.Context, producer roundProducer, sessionID uuid.UUID, projectID string, query string, images []generationruntime.ImagePart, options map[string]string) {
	var runInputTokens, runOutputTokens int
	defer func() {
		_ = l.store.UpdateTokenMetrics(sessionID, runInputTokens, runOutputTokens)
	}()

	contextSession, err := l.contextMgr.Open(ctx, conversationRefFromOptions(sessionID, options))
	if err != nil {
		l.failNativeRun(sessionID, 0, "context session open failed", err)
		return
	}

	textOnlyUserMsg := TextMessage(RoleUser, query)
	userMsg := textOnlyUserMsg
	if len(images) > 0 {
		userMsg = TextImageMessage(RoleUser, query, images)
	}
	if err := contextSession.Record(ctx, TrajectoryEntry{
		Message:        &userMsg,
		DurableMessage: &textOnlyUserMsg,
	}); err != nil {
		l.failNativeRun(sessionID, 0, "context user record failed", err)
		return
	}

	// Skill mode: filter tools to allowed set.
	activeRegistry := l.registry
	if _, isPublic := options["public_cody_mode"]; isPublic {
		activeRegistry = l.registry.Filter([]string{})
	} else if allowedCSV, ok := options["skill_allowed_tools"]; ok && allowedCSV != "" {
		allowed := strings.Split(allowedCSV, ",")
		activeRegistry = l.registry.Filter(allowed)
	}
	toolScope := newLiveToolScope(sessionID, activeRegistry)
	ctx = withLiveToolScope(ctx, toolScope)

	// Tool definitions — use deferred loading when the feature flag is enabled.
	var tools []ToolDefinition
	var deferredNames []string
	toolScopeVersion := -1
	rebuildToolDefinitions := func() {
		activeRegistry = toolScope.activeRegistry()
		if l.featureFlags != nil && l.featureFlags.GetBool(FlagDeferredToolsEnabled, false) {
			tools, deferredNames = activeRegistry.ToToolDefinitionsWithDefer()
		} else {
			tools = activeRegistry.ToToolDefinitions()
			deferredNames = nil
		}
		toolScopeVersion = toolScope.currentVersion()
	}
	rebuildToolDefinitions()

	// Memory recall — search project + global memories once before the loop.
	var relevantMemories []MemoryEntry
	if l.memoryStore != nil {
		if ownerID, ok := memoryOwnerFromContext(ctx); ok {
			if projectID != "" {
				if projMem, err := l.memoryStore.Search(ctx, ownerID, projectID, query, 3); err == nil {
					relevantMemories = append(relevantMemories, projMem...)
				}
			}
			if userMem, err := l.memoryStore.Search(ctx, ownerID, "", query, 3); err == nil {
				relevantMemories = append(relevantMemories, userMem...)
			}
			if len(relevantMemories) > 0 {
				for i := range relevantMemories {
					_ = l.memoryStore.Touch(ctx, ownerID, relevantMemories[i].ID)
				}
				l.events.emit(sessionID, Event{Type: "memory_recall", Data: map[string]any{
					"count": len(relevantMemories), "memories": relevantMemories,
				}})
			}
		}
	}

	stepNum := 0
	maxTokensRecoveryCount := 0
	lastAssistant := Message{}

	maxSteps := l.effectiveMaxSteps(options)
	for round := 0; round < maxSteps; round++ {
		if toolScope.currentVersion() != toolScopeVersion {
			rebuildToolDefinitions()
		}

		if canceled, _ := l.store.IsCancelled(sessionID); canceled {
			_ = l.store.SetFailed(sessionID, "canceled by user", stepNum)
			return
		}
		if ctx.Err() != nil {
			_ = l.store.SetFailed(sessionID, "execution timed out", stepNum)
			l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
			return
		}

		// --- Build system prompt (dynamic per-round) ---
		promptCtx := &PromptContext{
			ProjectID:        projectID,
			Model:            l.model,
			ToolNames:        activeRegistry.Names(),
			ToolCount:        activeRegistry.Len(),
			ContextWindow:    l.effectiveContextLimit(),
			TotalTokens:      runInputTokens + runOutputTokens,
			RelevantMemories: relevantMemories,
			Options:          options,
		}
		if cp, ok := options["custom_prompt"]; ok && cp != "" {
			promptCtx.CustomPrompt = cp
		}
		if skillPrompt, ok := options["skill_prompt"]; ok && skillPrompt != "" {
			promptCtx.CustomPrompt = skillPrompt
		}
		promptBuilder := l.promptBuilder
		if _, isPublicCody := options["public_cody_mode"]; isPublicCody {
			promptBuilder = NewPublicCodyPromptBuilder()
		} else if _, isCody := options["cody_mode"]; isCody {
			promptBuilder = NewCodyPromptBuilder()
		} else if options["surface"] == "draw" {
			// draw 有专属装配：通用 skill builder 的代码分析段（报告式输出
			// 格式、list_packages/list_projects 指引）与 draw 契约直接矛盾。
			promptBuilder = NewDrawPromptBuilder()
		} else if _, isSkill := options["skill_mode"]; isSkill {
			promptBuilder = NewSkillPromptBuilder()
		}
		systemPromptBlocks := promptBuilder.BuildBlocks(promptCtx)

		// --- Build the request (shared by both producers) ---
		req := ChatCompletionRequest{
			Model:              l.model,
			SystemPromptBlocks: systemPromptBlocks,
			Tools:              tools,
		}
		// Extended thinking — applies to both producers now (the streaming adapter
		// must forward Thinking; see router.go ChatCompleteStream).
		if l.featureFlags != nil {
			thinkingMode := l.featureFlags.GetString(FlagThinkingMode, "disabled")
			if thinkingMode != "disabled" && thinkingMode != "" {
				req.Thinking = &ThinkingConfig{Mode: ThinkingMode(thinkingMode)}
			}
		}
		prepared, err := contextSession.Prepare(ctx, PromptEnvelope{
			Request:          req,
			Provider:         l.llm.Name(),
			ContextLimit:     l.effectiveContextLimit(),
			OutputReserve:    l.cfg.ReservedOutputTokens,
			RunTokenBudget:   l.cfg.TokenBudget,
			RefetchableTools: refetchableToolNames(activeRegistry),
		})
		if err != nil {
			l.failNativeRun(sessionID, stepNum, "context prepare failed", err)
			return
		}
		if prepared.Report.Action != ContextPrepareUnchanged {
			l.events.emit(sessionID, Event{Type: "context_compact", Data: map[string]any{
				"action":         prepared.Report.Action,
				"before_tokens":  prepared.Report.BeforeTokens,
				"after_tokens":   prepared.Report.AfterTokens,
				"reactive_retry": prepared.Report.ReactiveRetry,
			}})
		}

		// --- Produce one assistant turn across the seam ---
		result, err := producer.Produce(ctx, sessionID, prepared.Request)
		if err != nil {
			if isPromptTooLongError(err) {
				recordErr := contextSession.Record(ctx, TrajectoryEntry{Failure: &ProviderFailure{
					Kind:  ProviderFailureContextWindowExceeded,
					Cause: err,
				}})
				if recordErr == nil {
					slog.Info("agent: provider context rejection recorded for one reactive recovery", "session_id", sessionID)
					// Context recovery retries the same ReAct round; it must not consume
					// the caller's semantic step budget.
					round--
					continue
				}
				err = recordErr
			}
			l.failNativeRun(sessionID, stepNum, fmt.Sprintf("LLM call failed at round %d", round), err)
			return
		}

		// --- Update token tracking ---
		runInputTokens += result.Usage.InputTokens
		runOutputTokens += result.Usage.OutputTokens
		l.tokenTracker.UpdateWithProvider(l.llm.Name(), TokenUsage{
			InputTokens: result.Usage.InputTokens, OutputTokens: result.Usage.OutputTokens,
		})

		assistantMessage := Message{Role: RoleAssistant, Content: result.Content}
		lastAssistant = assistantMessage
		usage := result.Usage
		if err := contextSession.Record(ctx, TrajectoryEntry{Message: &assistantMessage, Usage: &usage}); err != nil {
			l.failNativeRun(sessionID, stepNum, "context assistant record failed", err)
			return
		}

		switch result.StopReason {
		case StopReasonEndTurn:
			finalText := ExtractText(result.Content)
			_ = l.store.SetSuccess(sessionID, finalText, stepNum)
			l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: finalText}})
			l.extractMemoriesAsync(ctx, projectID, finalText)
			return

		case StopReasonToolUse:
			toolUses := ExtractToolUses(result.Content)
			if len(toolUses) == 0 {
				l.failNativeRun(sessionID, stepNum, "invalid tool_use response", ErrTrajectoryCorrupt)
				return
			}

			resultByID := make(map[string]ContentBlock, len(toolUses))
			toolNameByID := make(map[string]string, len(toolUses))
			executable := make([]ContentBlock, 0, len(toolUses))
			for i := range toolUses {
				tu := toolUses[i]
				toolNameByID[tu.ToolUseID] = tu.ToolName
				if tu.ToolName != "tool_search" {
					executable = append(executable, tu)
					continue
				}

				var searchArgs map[string]any
				_ = json.Unmarshal(tu.Input, &searchArgs)
				queryStr, _ := searchArgs["query"].(string)
				discovered := l.registry.SearchDeferred(deferredNames, queryStr)
				tools = append(tools, discovered...)
				discoveredNames := make([]string, 0, len(discovered))
				discoveredSet := make(map[string]struct{}, len(discovered))
				for _, definition := range discovered {
					discoveredNames = append(discoveredNames, definition.Name)
					discoveredSet[definition.Name] = struct{}{}
				}
				remaining := deferredNames[:0]
				for _, name := range deferredNames {
					if _, found := discoveredSet[name]; !found {
						remaining = append(remaining, name)
					}
				}
				deferredNames = remaining
				payload, _ := json.Marshal(map[string]any{"discovered_tools": discoveredNames})
				resultByID[tu.ToolUseID] = ToolResultBlock(tu.ToolUseID, string(payload), false)
			}

			// --- Partition into concurrent/serial batches and execute ---
			batches := PartitionToolCalls(executable, l.registry)
			for _, batch := range batches {
				if batch.Concurrent && len(batch.Calls) > 1 {
					blocks := l.executeToolBatchConcurrent(ctx, sessionID, &stepNum, batch.Calls)
					for i := range blocks {
						resultByID[blocks[i].ToolUseIDRef] = blocks[i]
					}
				} else {
					for i := range batch.Calls {
						tu := batch.Calls[i]
						block := l.executeNativeToolStep(ctx, sessionID, &stepNum, tu)
						resultByID[block.ToolUseIDRef] = block
					}
				}
			}

			allResultBlocks := make([]ContentBlock, 0, len(toolUses))
			for i := range toolUses {
				block, ok := resultByID[toolUses[i].ToolUseID]
				if !ok {
					l.failNativeRun(sessionID, stepNum, "missing tool result", ErrTrajectoryCorrupt)
					return
				}
				allResultBlocks = append(allResultBlocks, block)
			}

			toolMessage := Message{Role: RoleTool, Content: allResultBlocks}
			if err := contextSession.Record(ctx, TrajectoryEntry{Message: &toolMessage}); err != nil {
				l.failNativeRun(sessionID, stepNum, "context tool result record failed", err)
				return
			}

			// Tool use summary for frontend display.
			var summarySteps []StepCompleteData
			for i := range allResultBlocks {
				b := allResultBlocks[i]
				status := "success"
				if b.IsError {
					status = "failed"
				}
				summarySteps = append(summarySteps, StepCompleteData{ToolName: toolNameByID[b.ToolUseIDRef], Status: status})
			}
			if summary := GenerateToolUseSummary(summarySteps); summary != "" {
				l.events.emit(sessionID, Event{Type: "tool_use_summary", Data: map[string]string{"summary": summary}})
			}

		case StopReasonMaxTokens:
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
		}
	}

	// Max rounds reached.
	finalText := ExtractText(lastAssistant.Content)
	if finalText == "" {
		finalText = "分析已达到最大步数限制，基于已收集的信息结束。"
	}
	_ = l.store.SetSuccess(sessionID, finalText, stepNum)
	l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: finalText}})
}
