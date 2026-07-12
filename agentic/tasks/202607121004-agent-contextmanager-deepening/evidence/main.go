//go:build legacy_contextmanager_evidence

package main

import (
	"context"
	"fmt"
	"sort"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

func main() {
	messages := []agent.Message{
		agent.TextMessage(agent.RoleUser, "inspect"),
		{Role: agent.RoleAssistant, Content: []agent.ContentBlock{{Type: "tool_use", ToolUseID: "ok", ToolName: "read"}}},
		{Role: agent.RoleTool, Content: []agent.ContentBlock{{Type: "tool_result", ToolUseIDRef: "ok", Content: "result"}}},
		{Role: agent.RoleAssistant, Content: []agent.ContentBlock{{Type: "tool_use", ToolUseID: "failed", ToolName: "read"}}},
		{Role: agent.RoleTool, Content: []agent.ContentBlock{{Type: "tool_result", ToolUseIDRef: "failed", IsError: true}}},
	}

	compacted, err := (&agent.SnipStrategy{}).Compact(context.Background(), messages)
	if err != nil {
		panic(err)
	}
	uses, results := toolIDs(compacted)
	fmt.Printf("snip uses=%v results=%v orphan_tool_use=%v\n", uses, results, difference(uses, results))

	tracker := agent.NewTokenTracker()
	manager := agent.NewContextWindowManager(agent.DefaultContextWindowConfig(), tracker, nil)
	registry := agent.NewProviderRegistry()
	if err := registry.Register(agent.ProviderEntry{
		Name:              "small-provider",
		Provider:          fakeProvider{},
		ContextWindowSize: 128_000,
	}); err != nil {
		panic(err)
	}
	manager.SetProviderRegistry(registry)
	fmt.Printf("effective_window_before_first_provider_response=%d\n", manager.EffectiveWindowSize())
	tracker.UpdateWithProvider("small-provider", agent.TokenUsage{InputTokens: 105_000})
	fmt.Printf("effective_window_after_first_provider_response=%d\n", manager.EffectiveWindowSize())
	fmt.Printf("session_a_action=%s\n", actionName(manager.ShouldCompact()))
	fmt.Printf("session_b_before_own_call_action=%s\n", actionName(manager.ShouldCompact()))
	manager.RecordFailure()
	manager.RecordFailure()
	manager.RecordFailure()
	fmt.Printf("session_b_after_session_a_failures_action=%s\n", actionName(manager.ShouldCompact()))
}

type fakeProvider struct{}

func (fakeProvider) Name() string { return "small-provider" }

func (fakeProvider) Available() bool { return true }

func (fakeProvider) Complete(context.Context, agent.CompletionRequest) (*agent.CompletionResult, error) {
	return &agent.CompletionResult{}, nil
}

func (fakeProvider) ChatComplete(context.Context, agent.ChatCompletionRequest) (*agent.ChatCompletionResult, error) {
	return &agent.ChatCompletionResult{}, nil
}

func (fakeProvider) SupportsToolUse() bool { return true }

func actionName(action agent.CompactAction) string {
	switch action {
	case agent.CompactNone:
		return "none"
	case agent.CompactWarning:
		return "warning"
	case agent.CompactAuto:
		return "auto"
	case agent.CompactBlocking:
		return "blocking"
	case agent.CompactCircuitBreaker:
		return "circuit_breaker"
	default:
		return "unknown"
	}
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
