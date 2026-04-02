package agent

import (
	"os"
	"path/filepath"
	"testing"
)

func TestSkillLoader_LoadAll(t *testing.T) {
	dir := t.TempDir()

	// Write a valid skill
	skill1 := `
slug: security_audit
name: 安全审计
description: 综合安全审计
version: "1.0"
tags: [security, concurrency]
steps:
  - tool_name: list_packages
    description: 获取项目结构
    args_template: '{"project_id":"{{project_id}}"}'
synthesis_prompt: 生成安全报告
`
	os.WriteFile(filepath.Join(dir, "security.yaml"), []byte(skill1), 0644)

	// Write a second skill
	skill2 := `
slug: arch_review
name: 架构审查
description: 审查项目架构
version: "1.0"
steps:
  - tool_name: get_coupling_report
    description: 分析耦合度
    args_template: '{"project_id":"{{project_id}}"}'
synthesis_prompt: 生成架构报告
`
	os.WriteFile(filepath.Join(dir, "arch.yml"), []byte(skill2), 0644)

	// Write an invalid file (should be skipped)
	os.WriteFile(filepath.Join(dir, "bad.yaml"), []byte("not valid yaml: ["), 0644)

	// Write a non-yaml file (should be skipped)
	os.WriteFile(filepath.Join(dir, "readme.txt"), []byte("hello"), 0644)

	loader := NewSkillLoader(dir)
	skills, err := loader.LoadAll()
	if err != nil {
		t.Fatalf("LoadAll error: %v", err)
	}
	if len(skills) != 2 {
		t.Fatalf("expected 2 skills, got %d", len(skills))
	}
}

func TestSkillLoader_EmptyDir(t *testing.T) {
	loader := NewSkillLoader(t.TempDir())
	skills, _ := loader.LoadAll()
	if len(skills) != 0 {
		t.Errorf("expected 0 skills, got %d", len(skills))
	}
}

func TestSkillLoader_NonexistentDir(t *testing.T) {
	loader := NewSkillLoader("/nonexistent/dir")
	skills, _ := loader.LoadAll()
	if len(skills) != 0 {
		t.Errorf("expected 0 skills, got %d", len(skills))
	}
}

func TestSkill_ToStrategy(t *testing.T) {
	skill := &Skill{
		Slug:            "test",
		Description:     "test skill",
		SynthesisPrompt: "generate report",
		Steps: []StrategyStep{
			{ToolName: "list_packages", Description: "list", ArgsTemplate: "{}"},
		},
	}
	strategy := skill.ToStrategy()
	if strategy.Name != "test" {
		t.Errorf("name: got %s", strategy.Name)
	}
	if len(strategy.Steps) != 1 {
		t.Errorf("steps: got %d", len(strategy.Steps))
	}
}

func TestSearchSkills(t *testing.T) {
	skills := []*Skill{
		{Slug: "security", Name: "安全审计", Description: "并发安全检查", Tags: []string{"security"}},
		{Slug: "arch", Name: "架构审查", Description: "模块耦合分析", Tags: []string{"architecture"}},
		{Slug: "quality", Name: "质量检查", Description: "复杂度和死代码", Tags: []string{"quality"}},
	}

	// Search by name
	matches := SearchSkills(skills, "安全")
	if len(matches) != 1 || matches[0].Slug != "security" {
		t.Errorf("search '安全': got %d matches", len(matches))
	}

	// Search by description
	matches = SearchSkills(skills, "耦合")
	if len(matches) != 1 || matches[0].Slug != "arch" {
		t.Errorf("search '耦合': got %d matches", len(matches))
	}

	// Search by tag
	matches = SearchSkills(skills, "quality")
	if len(matches) != 1 || matches[0].Slug != "quality" {
		t.Errorf("search 'quality': got %d matches", len(matches))
	}

	// Empty query returns all
	matches = SearchSkills(skills, "")
	if len(matches) != 3 {
		t.Errorf("empty query: got %d matches", len(matches))
	}
}
