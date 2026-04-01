package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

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

	// Planner mode components (fallback when LLM doesn't support tool_use)
	planner     *Planner
	synthesizer *Synthesizer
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
	return &AgentLoop{
		llm:         llm,
		model:       model,
		registry:    registry,
		executor:    executor,
		contextMgr:  contextMgr,
		events:      events,
		store:       store,
		cfg:         cfg,
		planner:     NewPlanner(llm, model),
		synthesizer: NewSynthesizer(llm, model),
	}
}

// SupportsNativeToolUse returns true if the LLM supports native tool_use mode.
func (l *AgentLoop) SupportsNativeToolUse() bool {
	if chatLLM, ok := l.llm.(ChatCompletionProvider); ok {
		return chatLLM.SupportsToolUse()
	}
	return false
}

// RunFreeForm executes a free-form analysis session.
// Auto-selects native tool_use or Planner mode based on LLM capabilities.
func (l *AgentLoop) RunFreeForm(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string) {
	if l.SupportsNativeToolUse() {
		l.runNativeToolUse(ctx, sessionID, projectID, query, options)
	} else {
		l.runPlannerBased(ctx, sessionID, projectID, query, options)
	}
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

	// Build system prompt
	systemPrompt := l.buildNativeSystemPrompt(projectID)

	// Initialize messages with user query
	messages := []Message{TextMessage(RoleUser, query)}

	// Get tool definitions from registry
	tools := l.registry.ToToolDefinitions()

	var totalPromptTokens, totalCompletionTokens int
	stepNum := 0

	for round := 0; round < l.cfg.MaxSteps; round++ {
		if cancelled, _ := l.store.IsCancelled(sessionID); cancelled {
			_ = l.store.SetFailed(sessionID, "cancelled by user", stepNum)
			return
		}

		if ctx.Err() != nil {
			_ = l.store.SetFailed(sessionID, "execution timed out", stepNum)
			l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
			return
		}

		// Check token budget
		budgetAction := l.contextMgr.CheckBudget(totalPromptTokens, totalCompletionTokens)
		if budgetAction == BudgetCritical {
			slog.Info("agent: token budget critical in native loop, stopping", "session_id", sessionID)
			break
		}

		// Call LLM with tools
		llmStart := time.Now()
		result, err := chatLLM.ChatComplete(ctx, ChatCompletionRequest{
			Model:        l.model,
			SystemPrompt: systemPrompt,
			Messages:     messages,
			Tools:        tools,
		})
		llmDuration := time.Since(llmStart)

		if err != nil {
			slog.Error("agent: native tool_use LLM call failed", "session_id", sessionID, "round", round, "error", err)
			metrics.AgentLLMCallsTotal.WithLabelValues("native_loop", "failed").Inc()
			metrics.AgentLLMCallDuration.WithLabelValues("native_loop").Observe(llmDuration.Seconds())
			_ = l.store.SetFailed(sessionID, fmt.Sprintf("LLM call failed at round %d: %v", round, err), stepNum)
			l.events.emit(sessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
			return
		}

		metrics.AgentLLMCallsTotal.WithLabelValues("native_loop", "success").Inc()
		metrics.AgentLLMCallDuration.WithLabelValues("native_loop").Observe(llmDuration.Seconds())
		totalPromptTokens += result.PromptTokens
		totalCompletionTokens += result.CompletionTokens

		// Append assistant message to conversation
		assistantMsg := Message{Role: RoleAssistant, Content: result.Content}
		messages = append(messages, assistantMsg)

		// Emit text_delta for any text content blocks
		if text := ExtractText(result.Content); text != "" {
			l.events.emit(sessionID, Event{Type: "text_delta", Data: map[string]string{"text": text}})
		}

		switch result.StopReason {
		case StopReasonEndTurn:
			// LLM decided to stop — extract text as final result
			finalText := ExtractText(result.Content)
			_ = l.store.SetSuccess(sessionID, finalText, stepNum)
			l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: finalText}})
			return

		case StopReasonToolUse:
			// Execute all tool_use blocks
			toolUses := ExtractToolUses(result.Content)
			var toolResultBlocks []ContentBlock

			for _, tu := range toolUses {
				stepNum++

				// Emit step_start
				l.events.emit(sessionID, Event{Type: "step_start", Data: StepStartData{
					StepNumber: stepNum,
					StepType:   "act",
					ToolName:   tu.ToolName,
				}})
				l.events.emit(sessionID, Event{Type: "tool_use", Data: map[string]any{
					"tool_use_id": tu.ToolUseID,
					"tool_name":   tu.ToolName,
					"args":        json.RawMessage(tu.Input),
				}})

				// Execute tool
				start := time.Now()
				output, execErr := l.executor.Execute(ctx, tu.ToolName, string(tu.Input))
				duration := time.Since(start)

				metrics.AgentToolCallDuration.WithLabelValues(tu.ToolName).Observe(duration.Seconds())

				// Record step
				step := models.AgentStep{
					StepNumber: stepNum,
					StepType:   "act",
					ToolName:   tu.ToolName,
					ToolInput:  string(tu.Input),
					DurationMs: int(duration.Milliseconds()),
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
					step.Status = "success"
					step.ToolOutput = output
					metrics.AgentToolCallsTotal.WithLabelValues(tu.ToolName, "success").Inc()
				}

				_ = l.store.RecordStep(sessionID, step)

				// Emit step_complete
				l.events.emit(sessionID, Event{Type: "step_complete", Data: StepCompleteData{
					StepNumber: stepNum,
					StepType:   "act",
					ToolName:   tu.ToolName,
					Status:     step.Status,
					DurationMs: int(duration.Milliseconds()),
					Output:     truncate(output, 2000),
				}})
				l.events.emit(sessionID, Event{Type: "tool_result", Data: map[string]any{
					"tool_use_id": tu.ToolUseID,
					"result":      truncate(output, 2000),
					"is_error":    isError,
					"duration_ms": int(duration.Milliseconds()),
				}})

				toolResultBlocks = append(toolResultBlocks, ToolResultBlock(tu.ToolUseID, output, isError))
			}

			// Append tool results as a tool message
			messages = append(messages, Message{Role: RoleTool, Content: toolResultBlocks})

		case StopReasonMaxTokens:
			// Hit token limit — this shouldn't normally happen with tool_use
			slog.Warn("agent: max_tokens in native loop", "session_id", sessionID, "round", round)
			// Try to continue with truncated context
		}
	}

	// Max rounds reached — synthesize with whatever we have
	finalText := ExtractText(messages[len(messages)-1].Content)
	if finalText == "" {
		finalText = "分析已达到最大步数限制，基于已收集的信息结束。"
	}
	_ = l.store.SetSuccess(sessionID, finalText, stepNum)
	l.events.emit(sessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: finalText}})
}

// runPlannerBased is the legacy Planner-based ReAct loop.
// It delegates to the existing executeFreeForm logic in engine.go.
// This is a thin wrapper that keeps the same behavior as before.
func (l *AgentLoop) runPlannerBased(ctx context.Context, sessionID uuid.UUID, projectID string, query string, options map[string]string) {
	maxSteps := l.cfg.MaxSteps
	var history []stepRecord
	availableTools := l.executor.ListToolInfos()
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

// buildNativeSystemPrompt builds the system prompt for native tool_use mode.
func (l *AgentLoop) buildNativeSystemPrompt(projectID string) string {
	var sb strings.Builder
	sb.WriteString("你是 Code Scalpel 智能代码分析引擎。用户会提出代码分析问题，你通过调用工具收集数据，最终给出完整的分析报告。\n\n")
	sb.WriteString("## 工作方式\n\n")
	sb.WriteString("1. 分析用户的问题，确定需要收集哪些信息\n")
	sb.WriteString("2. 调用合适的工具获取数据（工具名和参数会通过 tool_use 发送）\n")
	sb.WriteString("3. 根据工具返回的数据继续分析，如需更多信息继续调用工具\n")
	sb.WriteString("4. 收集到足够信息后，生成结构化的 Markdown 分析报告\n\n")
	sb.WriteString("## 注意事项\n\n")
	sb.WriteString("- 所有工具都需要 project_id 参数，当前项目 ID 是：" + projectID + "\n")
	sb.WriteString("- 优先使用信息量大的工具（如 list_packages、get_call_hotspots）减少调用次数\n")
	sb.WriteString("- 不要重复调用相同参数的工具\n")
	sb.WriteString("- 当需要查找具体实体时，先用 search_entities 搜索\n")
	sb.WriteString("- 最终报告请使用中文，格式为 Markdown\n")
	return sb.String()
}
