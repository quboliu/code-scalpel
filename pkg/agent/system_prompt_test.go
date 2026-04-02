package agent

import (
	"strings"
	"testing"
)

func TestSystemPromptBuilder_Build(t *testing.T) {
	builder := NewSystemPromptBuilder()

	ctx := &PromptContext{
		ProjectID:     "proj-123",
		Model:         "claude-3",
		ToolNames:     []string{"list_packages", "search_entities"},
		ToolCount:     2,
		ContextWindow: 200000,
		TotalTokens:   0,
	}

	prompt := builder.Build(ctx)

	// Must contain identity section
	if !strings.Contains(prompt, "Code Scalpel") {
		t.Error("prompt should contain identity")
	}
	// Must contain project ID
	if !strings.Contains(prompt, "proj-123") {
		t.Error("prompt should contain project ID")
	}
	// Must contain workflow
	if !strings.Contains(prompt, "工作方式") {
		t.Error("prompt should contain workflow section")
	}
	// Should NOT contain budget hint (0% usage)
	if strings.Contains(prompt, "上下文预算") {
		t.Error("prompt should not contain budget hint at 0% usage")
	}
	// Should NOT contain tools hint (only 2 tools)
	if strings.Contains(prompt, "工具发现") {
		t.Error("prompt should not contain tools hint for 2 tools")
	}
}

func TestSystemPromptBuilder_BudgetHint(t *testing.T) {
	builder := NewSystemPromptBuilder()

	ctx := &PromptContext{
		ProjectID:     "proj-123",
		Model:         "claude-3",
		ToolCount:     2,
		ContextWindow: 100000,
		TotalTokens:   80000, // 80% usage
	}

	prompt := builder.Build(ctx)
	if !strings.Contains(prompt, "上下文预算") {
		t.Error("prompt should contain budget hint at 80% usage")
	}
}

func TestSystemPromptBuilder_ToolsHint(t *testing.T) {
	builder := NewSystemPromptBuilder()

	names := make([]string, 20)
	for i := range names {
		names[i] = "tool_" + string(rune('a'+i))
	}

	ctx := &PromptContext{
		ProjectID: "proj-123",
		Model:     "claude-3",
		ToolNames: names,
		ToolCount: 20,
	}

	prompt := builder.Build(ctx)
	if !strings.Contains(prompt, "工具发现") {
		t.Error("prompt should contain tools hint for 20 tools")
	}
}

func TestSystemPromptBuilder_CacheableSection(t *testing.T) {
	builder := NewSystemPromptBuilder()

	ctx1 := &PromptContext{ProjectID: "proj-1", Model: "m", ToolCount: 2}
	prompt1 := builder.Build(ctx1)

	// Second build with different projectID — static sections should be cached
	ctx2 := &PromptContext{ProjectID: "proj-2", Model: "m", ToolCount: 2}
	prompt2 := builder.Build(ctx2)

	// Identity (cacheable) should be same, environment (dynamic) should differ
	if !strings.Contains(prompt1, "proj-1") {
		t.Error("first build should contain proj-1")
	}
	if !strings.Contains(prompt2, "proj-2") {
		t.Error("second build should contain proj-2")
	}
	// Both should contain the same identity section
	if !strings.Contains(prompt2, "Code Scalpel") {
		t.Error("cached identity should persist")
	}
}

func TestSystemPromptBuilder_RelayContext(t *testing.T) {
	builder := NewSystemPromptBuilder()

	ctx := &PromptContext{
		ProjectID:    "proj-1",
		Model:        "m",
		ToolCount:    2,
		RelayContext: "前序会话已完成架构分析。",
	}

	prompt := builder.Build(ctx)
	if !strings.Contains(prompt, "接力会话") {
		t.Error("prompt should contain relay context section")
	}
	if !strings.Contains(prompt, "前序会话") {
		t.Error("prompt should contain relay content")
	}
}

func TestSystemPromptBuilder_Reset(t *testing.T) {
	builder := NewSystemPromptBuilder()

	ctx := &PromptContext{ProjectID: "p1", Model: "m", ToolCount: 2}
	builder.Build(ctx)

	builder.Reset()

	// After reset, cache should be empty — no panic, rebuild from scratch
	prompt := builder.Build(&PromptContext{ProjectID: "p2", Model: "m", ToolCount: 2})
	if !strings.Contains(prompt, "p2") {
		t.Error("after reset, should rebuild with new context")
	}
}
