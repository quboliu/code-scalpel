package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

// BenchmarkSnipStrategy measures the cheapest compaction strategy (no LLM).
func BenchmarkSnipStrategy(b *testing.B) {
	messages := generateBenchMessages(100)
	strategy := &SnipStrategy{}
	ctx := context.Background()
	b.ResetTimer()
	b.ReportAllocs()
	for b.Loop() {
		_, _ = strategy.Compact(ctx, messages)
	}
}

// BenchmarkTruncateStrategy measures truncation compaction.
func BenchmarkTruncateStrategy(b *testing.B) {
	for _, size := range []int{20, 50, 100, 200} {
		b.Run(fmt.Sprintf("msgs_%d", size), func(b *testing.B) {
			messages := generateBenchMessages(size)
			strategy := &TruncateStrategy{KeepRecent: 6, MaxChars: 200}
			ctx := context.Background()
			b.ResetTimer()
			b.ReportAllocs()
			for b.Loop() {
				_, _ = strategy.Compact(ctx, messages)
			}
		})
	}
}

// BenchmarkTokenTracker_Update measures single-threaded token tracking.
func BenchmarkTokenTracker_Update(b *testing.B) {
	tracker := NewTokenTracker()
	usage := TokenUsage{InputTokens: 100, OutputTokens: 50}
	b.ReportAllocs()
	for b.Loop() {
		tracker.Update(usage)
	}
}

// BenchmarkTokenTracker_Parallel measures lock contention under concurrent writes.
func BenchmarkTokenTracker_Parallel(b *testing.B) {
	tracker := NewTokenTracker()
	b.ReportAllocs()
	b.RunParallel(func(pb *testing.PB) {
		usage := TokenUsage{InputTokens: 100, OutputTokens: 50}
		for pb.Next() {
			tracker.UpdateWithProvider("test-provider", usage)
		}
	})
}

// BenchmarkEstimateTokens measures token estimation for different text types.
func BenchmarkEstimateTokens(b *testing.B) {
	b.Run("english", func(b *testing.B) {
		text := strings.Repeat("func HandleRequest(ctx context.Context) error ", 100)
		b.ReportAllocs()
		for b.Loop() {
			_ = EstimateTokens(text)
		}
	})
	b.Run("chinese", func(b *testing.B) {
		text := strings.Repeat("分析项目结构和代码质量指标", 100)
		b.ReportAllocs()
		for b.Loop() {
			_ = EstimateTokens(text)
		}
	})
	b.Run("mixed", func(b *testing.B) {
		text := strings.Repeat("分析 HandleRequest 函数的 context 参数传递路径", 100)
		b.ReportAllocs()
		for b.Loop() {
			_ = EstimateTokens(text)
		}
	})
}

// BenchmarkEstimateMessagesTokens measures token estimation for message lists.
func BenchmarkEstimateMessagesTokens(b *testing.B) {
	messages := generateBenchMessages(50)
	b.ReportAllocs()
	for b.Loop() {
		_ = EstimateMessagesTokens(messages)
	}
}

// BenchmarkMessageTokenEstimator measures the legacy estimator.
func BenchmarkMessageTokenEstimator(b *testing.B) {
	messages := generateBenchMessages(50)
	b.ReportAllocs()
	for b.Loop() {
		_ = MessageTokenEstimator(messages)
	}
}

// BenchmarkToolPartition measures tool call partitioning.
func BenchmarkToolPartition(b *testing.B) {
	registry := NewToolRegistry()
	// Register some tools with different concurrency safety
	registry.Register(&benchTool{name: "search_code", concurrent: true})
	registry.Register(&benchTool{name: "list_files", concurrent: true})
	registry.Register(&benchTool{name: "read_file", concurrent: true})
	registry.Register(&benchTool{name: "compile_code", concurrent: false})
	registry.Register(&benchTool{name: "run_tests", concurrent: false})

	toolUses := []ContentBlock{
		{Type: "tool_use", ToolUseID: "t1", ToolName: "search_code", Input: json.RawMessage(`{}`)},
		{Type: "tool_use", ToolUseID: "t2", ToolName: "list_files", Input: json.RawMessage(`{}`)},
		{Type: "tool_use", ToolUseID: "t3", ToolName: "compile_code", Input: json.RawMessage(`{}`)},
		{Type: "tool_use", ToolUseID: "t4", ToolName: "read_file", Input: json.RawMessage(`{}`)},
		{Type: "tool_use", ToolUseID: "t5", ToolName: "run_tests", Input: json.RawMessage(`{}`)},
		{Type: "tool_use", ToolUseID: "t6", ToolName: "search_code", Input: json.RawMessage(`{}`)},
	}

	b.ResetTimer()
	b.ReportAllocs()
	for b.Loop() {
		_ = PartitionToolCalls(toolUses, registry)
	}
}

// generateBenchMessages creates a realistic message history for benchmarking.
func generateBenchMessages(n int) []Message {
	messages := make([]Message, 0, n)
	for i := range n {
		switch i % 4 {
		case 0:
			messages = append(messages, TextMessage(RoleUser, fmt.Sprintf("请分析第 %d 个模块的性能问题", i)))
		case 1:
			messages = append(messages, Message{
				Role: RoleAssistant,
				Content: []ContentBlock{
					{Type: "tool_use", ToolUseID: fmt.Sprintf("t%d", i), ToolName: "search_code", Input: json.RawMessage(`{"pattern":"func.*Handler"}`)},
				},
			})
		case 2:
			messages = append(messages, Message{
				Role: RoleTool,
				Content: []ContentBlock{
					{Type: "tool_result", ToolUseIDRef: fmt.Sprintf("t%d", i-1), Content: strings.Repeat("search result line\n", 50)},
				},
			})
		case 3:
			messages = append(messages, TextMessage(RoleAssistant, fmt.Sprintf("分析结果：模块 %d 存在以下性能问题...", i)))
		}
	}
	return messages
}

// benchTool is a minimal Tool implementation for benchmarking.
type benchTool struct {
	name       string
	concurrent bool
}

func (t *benchTool) Name() string                                          { return t.name }
func (t *benchTool) Description() string                                   { return "bench tool" }
func (t *benchTool) Parameters() []ToolParam                               { return nil }
func (t *benchTool) IsReadOnly() bool                                      { return true }
func (t *benchTool) IsConcurrencySafe() bool                               { return t.concurrent }
func (t *benchTool) Category() ToolCategory                                { return ToolCategoryMeta }
func (t *benchTool) Validate(map[string]any) error                         { return nil }
func (t *benchTool) Execute(context.Context, map[string]any) (any, error)  { return "", nil }
