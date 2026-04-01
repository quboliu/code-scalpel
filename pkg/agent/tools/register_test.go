package tools

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

func TestRegisterGraphToolsCount(t *testing.T) {
	registry := agent.NewToolRegistry()
	// Pass nil client — we only test registration, not execution.
	RegisterGraphTools(registry, nil, nil)

	// We expect exactly 22 graph tools.
	if got := registry.Len(); got != 22 {
		t.Errorf("expected 22 graph tools, got %d", got)
		for _, name := range registry.Names() {
			t.Logf("  registered: %s", name)
		}
	}
}

func TestToolInterfaceCompliance(t *testing.T) {
	registry := agent.NewToolRegistry()
	RegisterGraphTools(registry, nil, nil)

	for _, tool := range registry.List() {
		// Every tool must have a non-empty name and description.
		if tool.Name() == "" {
			t.Error("tool has empty name")
		}
		if tool.Description() == "" {
			t.Errorf("tool %q has empty description", tool.Name())
		}
		// Every tool must have at least one parameter (project_id).
		params := tool.Parameters()
		if len(params) == 0 {
			t.Errorf("tool %q has no parameters", tool.Name())
		}
		// First parameter should be project_id for graph tools.
		if tool.Category() == agent.ToolCategoryGraph {
			if params[0].Name != "project_id" {
				t.Errorf("tool %q first param is %q, expected project_id", tool.Name(), params[0].Name)
			}
		}
		// All graph tools should be read-only and concurrency-safe.
		if tool.Category() == agent.ToolCategoryGraph {
			if !tool.IsReadOnly() {
				t.Errorf("graph tool %q should be read-only", tool.Name())
			}
			if !tool.IsConcurrencySafe() {
				t.Errorf("graph tool %q should be concurrency-safe", tool.Name())
			}
		}
	}
}

func TestRegistryFilter(t *testing.T) {
	registry := agent.NewToolRegistry()
	RegisterGraphTools(registry, nil, nil)

	filtered := registry.Filter([]string{"list_packages", "get_callers", "nonexistent"})
	if got := filtered.Len(); got != 2 {
		t.Errorf("expected 2 tools after filter, got %d", got)
	}
	if _, ok := filtered.Get("list_packages"); !ok {
		t.Error("list_packages should be in filtered registry")
	}
	if _, ok := filtered.Get("nonexistent"); ok {
		t.Error("nonexistent should not be in filtered registry")
	}
}

func TestRegistryWildcardFilter(t *testing.T) {
	registry := agent.NewToolRegistry()
	RegisterGraphTools(registry, nil, nil)

	filtered := registry.Filter([]string{"*"})
	if filtered.Len() != registry.Len() {
		t.Errorf("wildcard filter should return all %d tools, got %d", registry.Len(), filtered.Len())
	}
}

func TestToToolInfosBackwardCompatibility(t *testing.T) {
	registry := agent.NewToolRegistry()
	RegisterGraphTools(registry, nil, nil)

	infos := registry.ToToolInfos()
	if len(infos) != 22 {
		t.Errorf("expected 22 ToolInfos, got %d", len(infos))
	}
	for _, info := range infos {
		if info.Name == "" {
			t.Error("ToolInfo has empty name")
		}
		if len(info.Args) == 0 {
			t.Errorf("ToolInfo %q has no args", info.Name)
		}
	}
}

func TestToToolDefinitions(t *testing.T) {
	registry := agent.NewToolRegistry()
	RegisterGraphTools(registry, nil, nil)

	defs := registry.ToToolDefinitions()
	if len(defs) != 22 {
		t.Errorf("expected 22 ToolDefinitions, got %d", len(defs))
	}
	for _, def := range defs {
		if def.Name == "" {
			t.Error("ToolDefinition has empty name")
		}
		if def.InputSchema == nil {
			t.Errorf("ToolDefinition %q has nil schema", def.Name)
		}
		schema := def.InputSchema
		if schema["type"] != "object" {
			t.Errorf("ToolDefinition %q schema type is %v, expected object", def.Name, schema["type"])
		}
	}
}

func TestListByCategory(t *testing.T) {
	registry := agent.NewToolRegistry()
	RegisterGraphTools(registry, nil, nil)

	graphTools := registry.ListByCategory(agent.ToolCategoryGraph)
	fileTools := registry.ListByCategory(agent.ToolCategoryFile)

	// get_source_code is the only file category tool
	if len(fileTools) != 1 {
		t.Errorf("expected 1 file tool, got %d", len(fileTools))
	}
	if fileTools[0].Name() != "get_source_code" {
		t.Errorf("expected get_source_code, got %s", fileTools[0].Name())
	}

	// All others are graph tools (21)
	if len(graphTools) != 21 {
		t.Errorf("expected 21 graph tools, got %d", len(graphTools))
	}
}
