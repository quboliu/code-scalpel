package agent

import (
	"strings"
	"testing"
)

func TestGenerateToolUseSummary(t *testing.T) {
	steps := []StepCompleteData{
		{ToolName: "list_packages", Status: "success", DurationMs: 150},
		{ToolName: "search_entities", Status: "success", DurationMs: 80},
		{ToolName: "execute_cypher", Status: "failed", DurationMs: 5000},
	}

	summary := GenerateToolUseSummary(steps)

	if !strings.Contains(summary, "list_packages") {
		t.Error("should contain list_packages")
	}
	if !strings.Contains(summary, "✅") {
		t.Error("should contain success icon")
	}
	if !strings.Contains(summary, "❌") {
		t.Error("should contain failure icon")
	}
	if !strings.Contains(summary, "execute_cypher") {
		t.Error("should contain failed tool")
	}
}

func TestGenerateToolUseSummary_Empty(t *testing.T) {
	summary := GenerateToolUseSummary(nil)
	if summary != "" {
		t.Errorf("empty steps should return empty, got %q", summary)
	}
}
