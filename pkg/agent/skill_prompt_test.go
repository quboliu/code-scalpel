package agent

import (
	"strings"
	"testing"
)

// draw surface 有专属 prompt 装配：通用 skill builder 的代码分析段
// （「Markdown 报告」输出格式、list_packages 执行指南、list_projects 环境提示）
// 与 draw 契约直接矛盾，曾把模型推向报告式输出与白名单外的工具。此测试锁定
// DrawPromptBuilder 不含任何污染段，且 draw prompt 原样透传。
func TestDrawPromptBuilderHasNoAnalysisPollution(t *testing.T) {
	b := NewDrawPromptBuilder()
	ctx := &PromptContext{
		Model:        "deepseek-chat",
		ToolCount:    14,
		CustomPrompt: "【最高优先级 · 硬性工具契约】测试占位",
		Options:      map[string]string{"surface": "draw", "engine": "drawio"},
	}
	prompt := b.Build(ctx)

	for _, banned := range []string{"list_packages", "list_projects", "结构化报告", "可操作的改进建议", "分析要求"} {
		if strings.Contains(prompt, banned) {
			t.Errorf("draw prompt 不得包含代码分析污染段 %q", banned)
		}
	}
	for _, required := range []string{"Draw Agent 行为规范", "硬性工具契约", "环境信息"} {
		if !strings.Contains(prompt, required) {
			t.Errorf("draw prompt 必须包含 %q", required)
		}
	}
}

// 通用 skill builder 保持原样（代码分析场景仍需要报告式输出格式），防误伤。
func TestSkillPromptBuilderKeepsAnalysisSections(t *testing.T) {
	b := NewSkillPromptBuilder()
	ctx := &PromptContext{Model: "m", ToolCount: 3, CustomPrompt: "x"}
	prompt := b.Build(ctx)
	if !strings.Contains(prompt, "输出格式") || !strings.Contains(prompt, "分析要求") {
		t.Error("通用 skill builder 的分析段不应被移除")
	}
}
