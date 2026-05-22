package agent

import (
	"strings"
	"testing"
)

func TestSanitizeProjectProfileCardMarkdownRemovesChineseAssistantPreamble(t *testing.T) {
	input := "好的，遵照您的指示，以下是根据提供的分析数据生成的深度画像文章。\n\n---\n\n# Gin Web Framework 深度画像\n\n正文"

	got := sanitizeProjectProfileCardMarkdown(input)

	if !strings.HasPrefix(got, "# Gin Web Framework 深度画像") {
		t.Fatalf("expected markdown to start with heading, got %q", got)
	}
	assertNotContains(t, got, "好的")
	assertNotContains(t, got, "遵照您的指示")
	assertNotContains(t, got, "以下是")
}

func TestSanitizeProjectProfileCardMarkdownRemovesProvidedDataPreamble(t *testing.T) {
	input := "好的，这是根据您提供的分析数据生成的 Gin Web 框架深度画像报告。\n\n---\n\n# Gin Web Framework 深度画像报告\n\n正文"

	got := sanitizeProjectProfileCardMarkdown(input)

	if !strings.HasPrefix(got, "# Gin Web Framework 深度画像报告") {
		t.Fatalf("expected markdown to start with heading, got %q", got)
	}
	assertNotContains(t, got, "这是根据您提供的分析数据")
}

func TestSanitizeProjectProfileCardMarkdownRemovesEnglishAssistantPreamble(t *testing.T) {
	input := "Sure, here is the project profile card based on the provided analysis data.\n\n# Project Profile Card\n\nBody"

	got := sanitizeProjectProfileCardMarkdown(input)

	if !strings.HasPrefix(got, "# Project Profile Card") {
		t.Fatalf("expected markdown to start with heading, got %q", got)
	}
	assertNotContains(t, strings.ToLower(got), "sure")
	assertNotContains(t, strings.ToLower(got), "provided analysis")
}

func TestSanitizeProjectProfileCardMarkdownStripsWholeDocumentFence(t *testing.T) {
	input := "```markdown\n# Project Profile Card\n\nBody\n```"

	got := sanitizeProjectProfileCardMarkdown(input)

	if got != "# Project Profile Card\n\nBody" {
		t.Fatalf("unexpected sanitized markdown: %q", got)
	}
}

func TestSanitizeProjectProfileCardMarkdownKeepsLegitimateIntro(t *testing.T) {
	input := "Gin 是一个高性能 HTTP Web 框架。\n\n# 架构概览\n\n正文"

	got := sanitizeProjectProfileCardMarkdown(input)

	if got != input {
		t.Fatalf("expected legitimate intro to stay unchanged, got %q", got)
	}
}

func TestValidateProjectProfileCardMarkdownRejectsEnglishChineseProse(t *testing.T) {
	input := "# Gin Web Framework 深度画像\n\nGin 是一个用 Go 语言编写的高性能、轻量级 HTTP Web 框架，适合构建 RESTful API 服务和微服务架构。"

	err := validateProjectProfileCardMarkdown(input, "en")

	if err == nil {
		t.Fatal("expected English profile card validation to reject Chinese prose")
	}
}

func TestValidateProjectProfileCardMarkdownAllowsLegitimateChineseTransition(t *testing.T) {
	input := "# Gin Web Framework 深度画像\n\n以下是 Gin 框架核心模块的分析：\n\n- `gin.go`: 框架入口。"

	if err := validateProjectProfileCardMarkdown(input, "zh"); err != nil {
		t.Fatalf("expected legitimate Chinese transition to pass validation: %v", err)
	}
}

func TestValidateProjectProfileCardMarkdownAcceptsEnglishDocument(t *testing.T) {
	input := "# Gin Web Framework Profile\n\nGin is a high-performance HTTP web framework written in Go. It is suitable for REST APIs, middleware-heavy services, and lightweight web applications."

	if err := validateProjectProfileCardMarkdown(input, "en"); err != nil {
		t.Fatalf("expected English profile card to pass validation: %v", err)
	}
}

func TestValidateProjectProfileCardMarkdownRejectsNonHeadingStart(t *testing.T) {
	input := "This document describes the project.\n\n# Project Profile"

	err := validateProjectProfileCardMarkdown(input, "en")

	if err == nil {
		t.Fatal("expected profile card validation to reject non-heading start")
	}
}

func assertNotContains(t *testing.T, got, unwanted string) {
	t.Helper()
	if strings.Contains(got, unwanted) {
		t.Fatalf("expected output not to contain %q, got %q", unwanted, got)
	}
}
