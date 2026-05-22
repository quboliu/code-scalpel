package agent

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// Synthesizer generates a final analysis report from collected step results.
type Synthesizer struct {
	llm   CompletionProvider
	model string
}

// NewSynthesizer creates a synthesizer backed by the given LLM.
func NewSynthesizer(llm CompletionProvider, model string) *Synthesizer {
	return &Synthesizer{llm: llm, model: model}
}

const synthesizerSystemPrompt = `你是 Code Scalpel 智能分析引擎的报告生成器。请根据下面提供的分析步骤和数据，生成一份高质量的 Markdown 分析报告。

要求：
1. 结构清晰，使用标题、列表、表格等 Markdown 元素
2. 数据驱动，引用具体的分析数据
3. 提供可操作的建议
4. %s

%s`

// SynthesizeOptions holds optional parameters for Synthesize.
type SynthesizeOptions struct {
	ContextMgr     *ContextManager // If set, uses compaction for history
	OutputLanguage string
}

// Synthesize generates the final report from the analysis history.
func (s *Synthesizer) Synthesize(ctx context.Context, goal string, history []stepRecord, extraPrompt string, opts ...SynthesizeOptions) (string, error) {
	var opt SynthesizeOptions
	if len(opts) > 0 {
		opt = opts[0]
	}

	systemPrompt := fmt.Sprintf(synthesizerSystemPrompt, synthesisLanguageRequirement(opt.OutputLanguage), extraPrompt)

	// Apply compaction if ContextManager is available
	displayHistory := history
	if opt.ContextMgr != nil {
		displayHistory = opt.ContextMgr.CompactHistoryForSynthesis(history)
	}

	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("分析目标：%s\n\n", goal))
	sb.WriteString("分析数据：\n")

	for _, step := range displayHistory {
		if step.Status != "success" {
			continue
		}
		sb.WriteString(fmt.Sprintf("\n### %s（步骤 %d）\n", step.ToolName, step.Number))
		sb.WriteString(step.Output)
		sb.WriteString("\n")
	}

	llmStart := time.Now()
	result, err := s.llm.Complete(ctx, CompletionRequest{
		Model:        s.model,
		SystemPrompt: systemPrompt,
		UserPrompt:   sb.String(),
	})
	llmDuration := time.Since(llmStart)
	if err != nil {
		metrics.AgentLLMCallsTotal.WithLabelValues("synthesize", "failed").Inc()
		metrics.AgentLLMCallDuration.WithLabelValues("synthesize").Observe(llmDuration.Seconds())
		return "", fmt.Errorf("synthesizer LLM call failed: %w", err)
	}
	metrics.AgentLLMCallsTotal.WithLabelValues("synthesize", "success").Inc()
	metrics.AgentLLMCallDuration.WithLabelValues("synthesize").Observe(llmDuration.Seconds())
	if result.TotalTokens > 0 {
		metrics.AgentTokensConsumedTotal.WithLabelValues("synthesize", "prompt").Add(float64(result.PromptTokens))
		metrics.AgentTokensConsumedTotal.WithLabelValues("synthesize", "completion").Add(float64(result.CompletionTokens))
	}

	return strings.TrimSpace(result.Content), nil
}

func synthesisLanguageRequirement(outputLanguage string) string {
	switch strings.ToLower(strings.TrimSpace(outputLanguage)) {
	case "en", "en-us", "en_us":
		return "Use English for all prose, headings, table labels, and recommendations. Keep source identifiers, package names, function names, file paths, and quoted code unchanged."
	default:
		return "使用中文输出"
	}
}
