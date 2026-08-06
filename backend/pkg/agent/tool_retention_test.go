package agent

import "testing"

type resultPromptRetentionTool struct {
	*simpleTool
	retention ToolResultPromptRetention
}

func (t *resultPromptRetentionTool) ResultPromptRetention() ToolResultPromptRetention {
	return t.retention
}

func TestResultPromptRetentionFor_DefaultsToRawFull(t *testing.T) {
	readOnlyTool := &simpleTool{name: "read_only"}

	if got := ResultPromptRetentionFor(readOnlyTool); got != ToolResultPromptRetentionRawFull {
		t.Fatalf("read-only tool without explicit capability: got %q, want %q", got, ToolResultPromptRetentionRawFull)
	}
}

func TestResultPromptRetentionFor_RequiresExplicitRefetchableDeclaration(t *testing.T) {
	tests := []struct {
		name      string
		retention ToolResultPromptRetention
		want      ToolResultPromptRetention
	}{
		{
			name:      "refetchable",
			retention: ToolResultPromptRetentionRefetchable,
			want:      ToolResultPromptRetentionRefetchable,
		},
		{
			name:      "explicit raw full",
			retention: ToolResultPromptRetentionRawFull,
			want:      ToolResultPromptRetentionRawFull,
		},
		{
			name:      "unsupported value fails closed",
			retention: ToolResultPromptRetention("unsupported"),
			want:      ToolResultPromptRetentionRawFull,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			tool := &resultPromptRetentionTool{
				simpleTool: &simpleTool{name: tt.name},
				retention:  tt.retention,
			}
			if got := ResultPromptRetentionFor(tool); got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestToolRegistry_ResultPromptRetention(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&simpleTool{name: "default"})
	registry.MustRegister(&resultPromptRetentionTool{
		simpleTool: &simpleTool{name: "refetchable"},
		retention:  ToolResultPromptRetentionRefetchable,
	})

	if got, ok := registry.ResultPromptRetention("default"); !ok || got != ToolResultPromptRetentionRawFull {
		t.Fatalf("default tool: got (%q, %v), want (%q, true)", got, ok, ToolResultPromptRetentionRawFull)
	}
	if got, ok := registry.ResultPromptRetention("refetchable"); !ok || got != ToolResultPromptRetentionRefetchable {
		t.Fatalf("refetchable tool: got (%q, %v), want (%q, true)", got, ok, ToolResultPromptRetentionRefetchable)
	}
	if got, ok := registry.ResultPromptRetention("missing"); ok || got != ToolResultPromptRetentionRawFull {
		t.Fatalf("missing tool: got (%q, %v), want (%q, false)", got, ok, ToolResultPromptRetentionRawFull)
	}
}

func TestToolRegistry_FilterPreservesResultPromptRetention(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&resultPromptRetentionTool{
		simpleTool: &simpleTool{name: "refetchable"},
		retention:  ToolResultPromptRetentionRefetchable,
	})

	filtered := registry.Filter([]string{"refetchable"})
	if got, ok := filtered.ResultPromptRetention("refetchable"); !ok || got != ToolResultPromptRetentionRefetchable {
		t.Fatalf("filtered registry: got (%q, %v), want (%q, true)", got, ok, ToolResultPromptRetentionRefetchable)
	}
}
