package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// SessionRelay manages cross-session continuation (handoff) for long-running
// analysis tasks that exceed single-session step or time limits.
type SessionRelay struct {
	store *SessionStore
	llm   CompletionProvider
	model string
}

// NewSessionRelay creates a session relay manager.
func NewSessionRelay(store *SessionStore, llm CompletionProvider, model string) *SessionRelay {
	return &SessionRelay{store: store, llm: llm, model: model}
}

const handoffSystemPrompt = `你是 Code Scalpel 的会话交接摘要生成器。给定一个 Agent 分析会话的步骤记录，生成简洁的交接摘要。

摘要必须包含：
1. **已完成的分析**：列出已执行的工具和关键发现
2. **未完成的任务**：原始目标中尚未覆盖的部分
3. **下一步建议**：继续分析应优先执行的操作

要求：
- 简洁精炼，控制在 500-1000 字符
- 关键数据（如包名、函数名、指标值）必须保留
- 使用中文`

// Handoff generates a progress summary and creates a continuation session.
// The current session is marked as "relayed" and the new session inherits
// the goal, project, and progress context.
func (r *SessionRelay) Handoff(ctx context.Context, currentSessionID uuid.UUID) (*models.AgentSession, error) {
	// Load current session
	session, err := r.store.GetSession(currentSessionID)
	if err != nil {
		return nil, fmt.Errorf("load session: %w", err)
	}

	// Load steps
	steps, err := r.store.GetSteps(currentSessionID)
	if err != nil {
		return nil, fmt.Errorf("load steps: %w", err)
	}

	// Generate handoff summary
	summary, err := r.generateSummary(ctx, session, steps)
	if err != nil {
		return nil, fmt.Errorf("generate summary: %w", err)
	}

	// Determine relay chain ID
	chainID := session.RelayChainID
	if chainID == nil {
		// First relay: use the current session ID as the chain ID
		chainID = &currentSessionID
	}

	// Determine relay sequence
	nextSeq := session.RelaySequence + 1

	// Create continuation session
	newSession, err := r.store.CreateRelaySession(
		session.ProjectID,
		session.UserID,
		session.TaskType,
		session.Strategy,
		session.Input,
		&currentSessionID,
		chainID,
		nextSeq,
		summary,
	)
	if err != nil {
		return nil, fmt.Errorf("create relay session: %w", err)
	}

	// Mark current session as relayed
	if err := r.store.SetRelayed(currentSessionID, newSession.ID, summary); err != nil {
		slog.Error("agent: failed to mark session as relayed", "session_id", currentSessionID, "error", err)
	}

	slog.Info("agent: session relayed",
		"from", currentSessionID,
		"to", newSession.ID,
		"chain", chainID,
		"sequence", nextSeq,
	)

	return newSession, nil
}

func (r *SessionRelay) generateSummary(ctx context.Context, session *models.AgentSession, steps []models.AgentStep) (string, error) {
	// Build step overview for the LLM
	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("## 分析目标\n%s\n\n", extractGoal(session)))
	sb.WriteString(fmt.Sprintf("## 已执行步骤（共 %d 步）\n\n", len(steps)))

	for _, step := range steps {
		if step.StepType == "reason" {
			continue // Skip reasoning-only steps for brevity
		}
		status := "✅"
		if step.Status == "failed" {
			status = "❌"
		}
		sb.WriteString(fmt.Sprintf("- %s **%s** (步骤 %d): ", status, step.ToolName, step.StepNumber))
		if step.ToolOutput != "" {
			sb.WriteString(truncate(step.ToolOutput, 200))
		}
		if step.Status == "failed" && step.ToolOutput != "" {
			sb.WriteString(fmt.Sprintf(" [错误: %s]", truncate(step.ToolOutput, 100)))
		}
		sb.WriteString("\n")
	}

	llmStart := time.Now()
	result, err := r.llm.Complete(ctx, CompletionRequest{
		Model:        r.model,
		SystemPrompt: handoffSystemPrompt,
		UserPrompt:   sb.String(),
	})
	llmDuration := time.Since(llmStart)
	metrics.AgentLLMCallDuration.WithLabelValues("handoff").Observe(llmDuration.Seconds())
	if err != nil {
		metrics.AgentLLMCallsTotal.WithLabelValues("handoff", "failed").Inc()
		// Fallback: generate a simple summary without LLM
		return r.fallbackSummary(session, steps), nil
	}
	metrics.AgentLLMCallsTotal.WithLabelValues("handoff", "success").Inc()

	return strings.TrimSpace(result.Content), nil
}

// fallbackSummary generates a simple summary when LLM is unavailable.
func (r *SessionRelay) fallbackSummary(session *models.AgentSession, steps []models.AgentStep) string {
	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("前序会话已执行 %d 步。", len(steps)))

	var tools []string
	for _, step := range steps {
		if step.StepType == "act" && step.Status == "success" {
			tools = append(tools, step.ToolName)
		}
	}
	if len(tools) > 0 {
		sb.WriteString(fmt.Sprintf("已使用工具：%s。", strings.Join(tools, "、")))
	}
	sb.WriteString("请继续未完成的分析。")
	return sb.String()
}

// extractGoal extracts the user goal from session input or strategy.
func extractGoal(session *models.AgentSession) string {
	if session.Input != "" {
		var input map[string]any
		if err := parseJSON(session.Input, &input); err == nil {
			if q, ok := input["query"].(string); ok {
				return q
			}
			if g, ok := input["goal"].(string); ok {
				return g
			}
		}
	}
	return session.Strategy
}

func parseJSON(s string, v any) error {
	return json.Unmarshal([]byte(s), v)
}

// BuildRelayContext returns the context string to inject into the planner
// prompt for a continuation session.
func BuildRelayContext(session *models.AgentSession) string {
	if session.ProgressSummary == "" || session.RelaySequence == 0 {
		return ""
	}

	return fmt.Sprintf(`你是一个代码分析 Agent 的接力会话（第 %d 棒）。

## 前序工作摘要
%s

## 注意事项
- 不要重复前序会话已完成的分析
- 优先处理前序会话标记为"未完成"的项目
- 如果需要验证前序结论，可以有针对性地重新查询
`, session.RelaySequence+1, session.ProgressSummary)
}
