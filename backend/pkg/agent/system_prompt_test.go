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

func TestSystemPromptBuilder_GraphFirstSection(t *testing.T) {
	builder := NewSystemPromptBuilder()
	ctx := &PromptContext{
		ProjectID: "proj-123",
		Model:     "claude-3",
		ToolCount: 2,
		ToolNames: []string{"list_packages", "search_entities"},
	}

	prompt := builder.Build(ctx)

	if !strings.Contains(prompt, "Code Scalpel Agent — graph-first 检索约束") {
		t.Error("prompt should contain graph-first section title")
	}
	if !strings.Contains(prompt, "Neo4j 是项目的预构建结构索引") {
		t.Error("graph-first section should state neo4j index")
	}
	if !strings.Contains(prompt, "Tool selection by intent") {
		t.Error("graph-first section should include tool selection by intent")
	}
}

func TestSystemPromptBuilder_GraphFirstSectionOrder(t *testing.T) {
	builder := NewSystemPromptBuilder()

	ctx := &PromptContext{
		ProjectID:     "proj-graph-order",
		Model:         "claude-3",
		ToolCount:     2,
		ToolNames:     []string{"list_packages", "search_entities"},
		TotalTokens:   0,
		ContextWindow: 200000,
	}

	prompt := builder.Build(ctx)

	workflowIndex := strings.Index(prompt, "# 工作方式")
	if workflowIndex == -1 {
		t.Fatal("prompt missing workflow section")
	}

	graphIndex := strings.Index(prompt, "Code Scalpel Agent — graph-first 检索约束")
	if graphIndex == -1 {
		t.Fatal("prompt missing graph-first section")
	}

	toolUsageIndex := strings.Index(prompt, "# 工具使用策略")
	if toolUsageIndex == -1 {
		t.Fatal("prompt missing tool_usage section")
	}

	if workflowIndex >= graphIndex || graphIndex >= toolUsageIndex {
		t.Errorf("graph-first section should be between workflow and tool_usage, got workflow=%d graph=%d tool_usage=%d", workflowIndex, graphIndex, toolUsageIndex)
	}
}

func TestSystemPromptBuilder_GraphFirstEmbed(t *testing.T) {
	builder := NewSystemPromptBuilder()
	ctx := &PromptContext{
		ProjectID: "proj-embed",
		Model:     "claude-3",
		ToolCount: 2,
	}

	prompt := builder.Build(ctx)
	embedded := strings.TrimSpace(graphFirstPrompt)
	if embedded == "" {
		t.Fatal("embedded graph-first prompt is empty")
	}

	if !strings.Contains(prompt, embedded) {
		t.Fatal("prompt should include embedded graph-first prompt content")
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

func TestSystemPromptBuilder_GraphFirstDisabledByEnv(t *testing.T) {
	// W2 P0.3 A/B baseline arm 用例：env var=true 时 graph_first 段为空
	t.Setenv("CS_AGENT_GRAPH_FIRST_DISABLED", "true")
	builder := NewSystemPromptBuilder()

	ctx := &PromptContext{ProjectID: "p1", Model: "m", ToolCount: 5}
	prompt := builder.Build(ctx)

	if strings.Contains(prompt, "Code Scalpel Agent — graph-first 检索约束") {
		t.Error("graph-first section should be disabled by CS_AGENT_GRAPH_FIRST_DISABLED=true")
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

func TestSystemPromptBuilder_GraphFirstDisabledByOption(t *testing.T) {
	// W7 P1 A/B 实测开关 (per-request override)：
	// ctx.Options["graph_first_disabled"]="true" 时段为空，不需 server restart 切 env
	builder := NewSystemPromptBuilder()

	ctx := &PromptContext{
		ProjectID: "p1",
		Model:     "m",
		ToolCount: 5,
		Options:   map[string]string{"graph_first_disabled": "true"},
	}
	prompt := builder.Build(ctx)
	if strings.Contains(prompt, "Code Scalpel Agent — graph-first 检索约束") {
		t.Error("graph-first section should be disabled by ctx.Options graph_first_disabled=true")
	}

	// Reset + 不设 Options → 段应启用
	builder.Reset()
	ctx2 := &PromptContext{ProjectID: "p2", Model: "m", ToolCount: 5}
	prompt2 := builder.Build(ctx2)
	if !strings.Contains(prompt2, "Code Scalpel Agent — graph-first 检索约束") {
		t.Error("graph-first section should be present when Options not set")
	}
}

func TestSystemPromptBuilder_QAGuidanceOnlyForQASurface(t *testing.T) {
	// QA 表面专属高效检索引导：surface=qa 时注入，含 hybrid_retrieve；其它表面段为空。
	builder := NewSystemPromptBuilder()

	qaCtx := &PromptContext{
		ProjectID: "p-qa",
		Model:     "m",
		ToolCount: 5,
		Options:   map[string]string{"surface": "qa"},
	}
	qaPrompt := builder.Build(qaCtx)
	if !strings.Contains(qaPrompt, "问答检索策略") {
		t.Error("QA surface should get the QA guidance section")
	}
	if !strings.Contains(qaPrompt, "hybrid_retrieve") {
		t.Error("QA guidance should surface hybrid_retrieve as the preferred retriever")
	}

	// 非 QA 表面（含默认 builder 的 ask/code-agent）→ 段为空，零影响。
	// 因 QA 段非缓存，同一 builder 连续 build 不会泄漏。
	nonQACtx := &PromptContext{
		ProjectID: "p-ask",
		Model:     "m",
		ToolCount: 5,
		Options:   map[string]string{"surface": "ask"},
	}
	nonQAPrompt := builder.Build(nonQACtx)
	if strings.Contains(nonQAPrompt, "问答检索策略") {
		t.Error("non-QA surface must NOT get the QA guidance section (no leak)")
	}

	// 无 Options（旧调用路径）→ 也不注入。
	noOptCtx := &PromptContext{ProjectID: "p-none", Model: "m", ToolCount: 5}
	if strings.Contains(builder.Build(noOptCtx), "问答检索策略") {
		t.Error("nil/absent surface must NOT get the QA guidance section")
	}
}
