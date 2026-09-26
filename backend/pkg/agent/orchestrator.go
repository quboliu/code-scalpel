package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"golang.org/x/sync/errgroup"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// SubTask represents a decomposed sub-task from the orchestrator.
type SubTask struct {
	ID        string   `json:"id"`
	Goal      string   `json:"goal"`
	ToolScope []string `json:"tool_scope,omitempty"` // allowed tools (empty = all)
	MaxSteps  int      `json:"max_steps,omitempty"`  // 0 = use default
}

// SubTaskResult holds the result from a completed sub-task.
type SubTaskResult struct {
	TaskID    string `json:"task_id"`
	SessionID string `json:"session_id"`
	Summary   string `json:"summary"` // condensed result (~1000-2000 tokens)
	Status    string `json:"status"`
	Error     string `json:"error,omitempty"`
}

// OrchestrateRequest is the input for an orchestrated multi-agent analysis.
type OrchestrateRequest struct {
	ProjectID  uuid.UUID `json:"project_id"`
	UserID     uuid.UUID `json:"user_id"`
	Goal       string    `json:"goal"`
	MaxWorkers int       `json:"max_workers,omitempty"` // max parallel sub-sessions (default 3)
}

// OrchestrateResult holds the aggregated output from orchestration.
type OrchestrateResult struct {
	SessionID  uuid.UUID       `json:"session_id"`
	SubResults []SubTaskResult `json:"sub_results"`
	Synthesis  string          `json:"synthesis"`
}

// Orchestrator coordinates multi-agent analysis by decomposing a goal
// into sub-tasks, running them as parallel agent sessions, and synthesizing
// the results into a unified report.
type Orchestrator struct {
	engine *Engine
	llm    CompletionProvider
	model  string
}

// NewOrchestrator creates an orchestrator backed by the given engine.
func NewOrchestrator(engine *Engine, llm CompletionProvider, model string) *Orchestrator {
	return &Orchestrator{engine: engine, llm: llm, model: model}
}

const decomposeSystemPrompt = `你是 Code Scalpel 的任务分解规划器。给定一个代码分析目标，将其分解为 2-5 个可以并行执行的子任务。

每个子任务应该：
- 有独立的分析目标，不依赖其他子任务的结果
- 关注不同的分析维度（如架构、安全、性能、依赖、代码质量）
- 目标描述清晰具体

返回严格的 JSON 数组（不要用 markdown code block 包裹）：

[
  {"id": "arch", "goal": "分析项目的整体架构..."},
  {"id": "security", "goal": "扫描安全风险和并发问题..."},
  {"id": "quality", "goal": "评估代码质量和复杂度..."}
]`

const aggregateSystemPrompt = `你是 Code Scalpel 的报告聚合器。给定多个子分析的结果摘要，生成一份统一的综合分析报告。

要求：
1. 整合所有子分析的发现，消除重复
2. 按重要性排序，突出关键发现
3. 提供全局性的分析结论和建议
4. 使用中文输出，结构清晰（标题、列表、表格）`

// Run executes the orchestrated analysis.
func (o *Orchestrator) Run(ctx context.Context, req OrchestrateRequest) (*OrchestrateResult, error) {
	maxWorkers := req.MaxWorkers
	if maxWorkers <= 0 {
		maxWorkers = 3
	}

	// Create the parent session
	pid := req.ProjectID
	parentSession, err := o.engine.store.CreateSession(
		&pid, req.UserID, "orchestrate", "multi-agent", "",
	)
	if err != nil {
		return nil, fmt.Errorf("create orchestrate session: %w", err)
	}
	ctx, release, err := o.engine.bindSessionRun(ctx, parentSession.ID)
	if err != nil {
		return nil, err
	}
	defer release()
	if err := o.engine.store.SetRunning(parentSession.ID); err != nil {
		emitStoredTerminal(o.engine.store, o.engine.events, parentSession.ID)
		return nil, err
	}

	// Step 1: Decompose the goal into sub-tasks
	subTasks, err := o.decompose(ctx, req.Goal)
	if err != nil {
		if !stopSessionIfNeeded(ctx, o.engine.store, o.engine.events, parentSession.ID, 0) {
			finishSession(o.engine.store, o.engine.events, parentSession.ID, models.AgentStatusFailed, fmt.Sprintf("decomposition failed: %v", err), 0)
		}
		return nil, fmt.Errorf("decompose: %w", err)
	}
	if stopSessionIfNeeded(ctx, o.engine.store, o.engine.events, parentSession.ID, 0) {
		return nil, fmt.Errorf("orchestrated session stopped after decomposition")
	}
	slog.Info("orchestrator: decomposed into sub-tasks", "count", len(subTasks), "session_id", parentSession.ID)

	// Step 2: Execute sub-tasks in parallel
	g, gCtx := errgroup.WithContext(ctx)
	g.SetLimit(maxWorkers)
	results := make([]SubTaskResult, len(subTasks))

	for i, task := range subTasks {
		i, task := i, task
		g.Go(func() error {
			result := o.executeSubTask(gCtx, req.ProjectID, req.UserID, task)
			results[i] = result
			return nil // Don't fail the group on individual task failure
		})
	}
	_ = g.Wait()
	if stopSessionIfNeeded(ctx, o.engine.store, o.engine.events, parentSession.ID, len(subTasks)) {
		return nil, fmt.Errorf("orchestrated session stopped before aggregation")
	}

	// Step 3: Aggregate results
	synthesis, err := o.aggregate(ctx, req.Goal, results)
	if err != nil {
		if !stopSessionIfNeeded(ctx, o.engine.store, o.engine.events, parentSession.ID, len(subTasks)) {
			finishSession(o.engine.store, o.engine.events, parentSession.ID, models.AgentStatusFailed, fmt.Sprintf("aggregation failed: %v", err), len(subTasks))
		}
		return nil, fmt.Errorf("aggregate: %w", err)
	}

	if stopSessionIfNeeded(ctx, o.engine.store, o.engine.events, parentSession.ID, len(subTasks)) {
		return nil, fmt.Errorf("orchestrated session stopped before completion")
	}
	if err := o.engine.store.SetSuccess(parentSession.ID, synthesis, len(subTasks)); err != nil {
		emitStoredTerminal(o.engine.store, o.engine.events, parentSession.ID)
		return nil, err
	}
	emitStoredTerminal(o.engine.store, o.engine.events, parentSession.ID)

	return &OrchestrateResult{
		SessionID:  parentSession.ID,
		SubResults: results,
		Synthesis:  synthesis,
	}, nil
}

func (o *Orchestrator) decompose(ctx context.Context, goal string) ([]SubTask, error) {
	llmStart := time.Now()
	result, err := o.llm.Complete(ctx, CompletionRequest{
		Model:        o.model,
		SystemPrompt: decomposeSystemPrompt,
		UserPrompt:   fmt.Sprintf("分析目标：%s", goal),
	})
	llmDuration := time.Since(llmStart)
	metrics.AgentLLMCallDuration.WithLabelValues("decompose").Observe(llmDuration.Seconds())
	if err != nil {
		metrics.AgentLLMCallsTotal.WithLabelValues("decompose", "failed").Inc()
		return nil, err
	}
	metrics.AgentLLMCallsTotal.WithLabelValues("decompose", "success").Inc()

	// Parse JSON array from response
	cleaned := strings.TrimSpace(result.Content)
	if idx := strings.Index(cleaned, "["); idx >= 0 {
		if end := strings.LastIndex(cleaned, "]"); end > idx {
			cleaned = cleaned[idx : end+1]
		}
	}

	var tasks []SubTask
	if err := json.Unmarshal([]byte(cleaned), &tasks); err != nil {
		return nil, fmt.Errorf("parse decomposition: %w (raw: %s)", err, truncate(result.Content, 500))
	}

	if len(tasks) == 0 {
		return nil, fmt.Errorf("decomposition produced no sub-tasks")
	}
	if len(tasks) > 5 {
		tasks = tasks[:5] // Cap at 5
	}

	return tasks, nil
}

func (o *Orchestrator) executeSubTask(ctx context.Context, projectID, userID uuid.UUID, task SubTask) SubTaskResult {
	result := SubTaskResult{
		TaskID: task.ID,
		Status: "failed",
	}

	// Create and run a sub-session
	sessionID, err := o.engine.RunAsk(ctx, projectID, userID, task.Goal, nil)
	if err != nil {
		result.Error = err.Error()
		return result
	}
	result.SessionID = sessionID.String()

	// Wait for the sub-session to complete
	deadline := time.After(o.engine.cfg.MaxTimeout)
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			result.Error = "context canceled"
			return result
		case <-deadline:
			result.Error = "sub-task timed out"
			return result
		case <-ticker.C:
			session, err := o.engine.store.GetSession(sessionID)
			if err != nil {
				continue
			}
			switch session.Status {
			case "success":
				result.Status = "success"
				result.Summary = condenseSummary(session.Result)
				return result
			case "failed", "canceled":
				result.Status = string(session.Status)
				result.Error = session.ErrorMsg
				return result
			}
			// Still running, continue polling
		}
	}
}

// condenseSummary shortens a full report to ~1500 chars for aggregation context.
func condenseSummary(report string) string {
	if len(report) <= 1500 {
		return report
	}
	return report[:1200] + "\n\n...(已压缩)...\n\n" + report[len(report)-200:]
}

func (o *Orchestrator) aggregate(ctx context.Context, goal string, results []SubTaskResult) (string, error) {
	var sb strings.Builder
	fmt.Fprintf(&sb, "## 综合分析目标\n%s\n\n", goal)
	sb.WriteString("## 各维度分析结果\n\n")

	successCount := 0
	for _, r := range results {
		fmt.Fprintf(&sb, "### 子任务: %s (状态: %s)\n", r.TaskID, r.Status)
		if r.Status == "success" {
			sb.WriteString(r.Summary)
			successCount++
		} else {
			fmt.Fprintf(&sb, "执行失败: %s", r.Error)
		}
		sb.WriteString("\n\n")
	}

	if successCount == 0 {
		return "", fmt.Errorf("all sub-tasks failed")
	}

	llmStart := time.Now()
	result, err := o.llm.Complete(ctx, CompletionRequest{
		Model:        o.model,
		SystemPrompt: aggregateSystemPrompt,
		UserPrompt:   sb.String(),
	})
	llmDuration := time.Since(llmStart)
	metrics.AgentLLMCallDuration.WithLabelValues("aggregate").Observe(llmDuration.Seconds())
	if err != nil {
		metrics.AgentLLMCallsTotal.WithLabelValues("aggregate", "failed").Inc()
		return "", err
	}
	metrics.AgentLLMCallsTotal.WithLabelValues("aggregate", "success").Inc()

	return strings.TrimSpace(result.Content), nil
}
