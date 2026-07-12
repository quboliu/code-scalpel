//go:build legacy_contextmanager_evidence

package main

import (
	"context"
	"encoding/json"
	"fmt"
	"reflect"
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/contextmanager"
)

type summaryLLM struct{}

func (summaryLLM) Name() string    { return "evidence" }
func (summaryLLM) Available() bool { return true }
func (summaryLLM) Complete(context.Context, agent.CompletionRequest) (*agent.CompletionResult, error) {
	return &agent.CompletionResult{Content: "older history"}, nil
}

func main() {
	validMultiTool := []agent.Message{
		agent.TextMessage(agent.RoleUser, "inspect"),
		toolUse("first"),
		toolResult("first"),
		toolUse("second"),
		toolResult("second"),
		agent.TextMessage(agent.RoleAssistant, "done"),
	}
	summarized, err := (&agent.SummarizeStrategy{LLM: summaryLLM{}}).Compact(context.Background(), validMultiTool)
	if err != nil {
		panic(err)
	}
	printPairing("legacy_summarize", summarized)

	toolUseJSON, err := json.Marshal(toolUse("stored").Content)
	if err != nil {
		panic(err)
	}
	converted := contextmanager.ToLLMMessages([]models.Message{
		{Role: "assistant", Content: string(toolUseJSON)},
		{Role: "user", Content: `{corrupt tool_result row`},
	})
	printPairing("canonical_row_conversion", converted)

	tracker := agent.NewTokenTracker()
	cfg := agent.DefaultContextWindowConfig()
	cfg.ContextWindowSize = 100
	cfg.ReservedOutputTokens = 0
	manager := agent.NewContextWindowManager(cfg, tracker, nil)
	oversizedFirstRequest := []agent.Message{
		agent.TextMessage(agent.RoleUser, strings.Repeat("x", 10_000)),
	}
	fmt.Printf("first_request action=%d estimated_tokens=%d effective_window=%d\n",
		manager.ShouldCompact(), agent.EstimateMessagesTokens(oversizedFirstRequest), manager.EffectiveWindowSize())

	unchanged, result, compactErr := manager.RunCompact(context.Background(), oversizedFirstRequest)
	fmt.Printf("reactive_noop err_nil=%t result_nil=%t messages_unchanged=%t\n",
		compactErr == nil, result == nil, reflect.DeepEqual(unchanged, oversizedFirstRequest))
}

func toolUse(id string) agent.Message {
	return agent.Message{Role: agent.RoleAssistant, Content: []agent.ContentBlock{{
		Type: "tool_use", ToolUseID: id, ToolName: "read", Input: json.RawMessage(`{}`),
	}}}
}

func toolResult(id string) agent.Message {
	return agent.Message{Role: agent.RoleTool, Content: []agent.ContentBlock{
		agent.ToolResultBlock(id, "ok", false),
	}}
}

func printPairing(label string, messages []agent.Message) {
	uses, results := toolIDs(messages)
	fmt.Printf("%s uses=%v results=%v orphan_uses=%v orphan_results=%v\n",
		label, uses, results, difference(uses, results), difference(results, uses))
}

func toolIDs(messages []agent.Message) ([]string, []string) {
	var uses, results []string
	for _, message := range messages {
		for i := range message.Content {
			block := message.Content[i]
			switch block.Type {
			case "tool_use":
				uses = append(uses, block.ToolUseID)
			case "tool_result":
				results = append(results, block.ToolUseIDRef)
			}
		}
	}
	sort.Strings(uses)
	sort.Strings(results)
	return uses, results
}

func difference(left, right []string) []string {
	seen := make(map[string]struct{}, len(right))
	for _, value := range right {
		seen[value] = struct{}{}
	}
	var out []string
	for _, value := range left {
		if _, ok := seen[value]; !ok {
			out = append(out, value)
		}
	}
	return out
}
