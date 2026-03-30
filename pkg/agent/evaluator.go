package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// Evaluator assesses the quality of a synthesized report and provides
// feedback for improvement. It runs as a separate LLM call with an
// independent perspective (not the generator evaluating its own work).
type Evaluator struct {
	llm   CompletionProvider
	model string
}

// NewEvaluator creates an evaluator backed by the given LLM.
func NewEvaluator(llm CompletionProvider, model string) *Evaluator {
	return &Evaluator{llm: llm, model: model}
}

// EvalResult holds the evaluation outcome.
type EvalResult struct {
	Score        float64 `json:"score"`        // 0.0 - 1.0
	Passed       bool    `json:"passed"`       // score >= threshold
	Completeness float64 `json:"completeness"` // covers all aspects of the goal
	Accuracy     float64 `json:"accuracy"`     // conclusions supported by data
	Actionability float64 `json:"actionability"` // recommendations are specific
	Feedback     string  `json:"feedback"`     // improvement suggestions
}

const evaluatorSystemPrompt = `你是 Code Scalpel 分析报告的质量评估器。你的任务是客观评估一份代码分析报告的质量。

## 评估维度

1. **完整性** (completeness)：报告是否覆盖了分析目标的各个方面？是否有遗漏？
2. **准确性** (accuracy)：报告中的结论是否有分析数据支撑？是否存在未经验证的断言？
3. **可操作性** (actionability)：报告中的建议是否具体、可执行？还是过于笼统？

## 返回格式

返回严格的 JSON（不要用 markdown code block 包裹）：

{"score": 0.85, "completeness": 0.9, "accuracy": 0.8, "actionability": 0.85, "feedback": "报告在 X 方面有遗漏，建议补充 Y 的分析..."}

- score 是三个维度的加权平均（completeness: 0.4, accuracy: 0.35, actionability: 0.25）
- 如果报告质量不足（score < 0.7），feedback 必须给出具体改进建议
- 如果报告质量良好（score >= 0.7），feedback 可以为空`

// Evaluate assesses the quality of a synthesized report.
func (ev *Evaluator) Evaluate(ctx context.Context, goal string, report string, stepSummaries []string) (*EvalResult, error) {
	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("## 分析目标\n%s\n\n", goal))
	sb.WriteString(fmt.Sprintf("## 待评估报告\n%s\n\n", report))
	if len(stepSummaries) > 0 {
		sb.WriteString("## 可用的分析数据（用于验证报告准确性）\n")
		for i, s := range stepSummaries {
			sb.WriteString(fmt.Sprintf("%d. %s\n", i+1, truncate(s, 300)))
		}
	}

	llmStart := time.Now()
	result, err := ev.llm.Complete(ctx, CompletionRequest{
		Model:        ev.model,
		SystemPrompt: evaluatorSystemPrompt,
		UserPrompt:   sb.String(),
	})
	llmDuration := time.Since(llmStart)
	if err != nil {
		metrics.AgentLLMCallsTotal.WithLabelValues("evaluate", "failed").Inc()
		metrics.AgentLLMCallDuration.WithLabelValues("evaluate").Observe(llmDuration.Seconds())
		return nil, fmt.Errorf("evaluator LLM call failed: %w", err)
	}
	metrics.AgentLLMCallsTotal.WithLabelValues("evaluate", "success").Inc()
	metrics.AgentLLMCallDuration.WithLabelValues("evaluate").Observe(llmDuration.Seconds())
	if result.TotalTokens > 0 {
		metrics.AgentTokensConsumedTotal.WithLabelValues("evaluate", "prompt").Add(float64(result.PromptTokens))
		metrics.AgentTokensConsumedTotal.WithLabelValues("evaluate", "completion").Add(float64(result.CompletionTokens))
	}

	return parseEvalResponse(result.Content)
}

func parseEvalResponse(content string) (*EvalResult, error) {
	cleaned := strings.TrimSpace(content)
	if idx := strings.Index(cleaned, "{"); idx >= 0 {
		if end := strings.LastIndex(cleaned, "}"); end > idx {
			cleaned = cleaned[idx : end+1]
		}
	}

	var eval EvalResult
	if err := json.Unmarshal([]byte(cleaned), &eval); err != nil {
		return nil, fmt.Errorf("parse evaluator response: %w (raw: %s)", err, truncate(content, 500))
	}

	// Compute weighted score if not set
	if eval.Score == 0 && (eval.Completeness > 0 || eval.Accuracy > 0 || eval.Actionability > 0) {
		eval.Score = eval.Completeness*0.4 + eval.Accuracy*0.35 + eval.Actionability*0.25
	}

	return &eval, nil
}
