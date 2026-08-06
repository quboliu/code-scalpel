package tools

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

type registerTestReadModel struct {
	insights     query.InsightReader
	traversal    query.TraversalReader
	raw          query.RawReader
	navigation   query.NavigationReader
	dependency   query.DependencyReader
	callGraph    query.CallGraphReader
	relations    query.EntityRelationReader
	quality      query.QualityReader
	entitySearch query.EntitySearchReader
}

func newRegisterTestReadModel() registerTestReadModel {
	return registerTestReadModel{
		insights:     &memstore.InsightFake{},
		traversal:    &memstore.TraversalFake{},
		raw:          memstore.RawFake{},
		navigation:   &memstore.NavigationFake{},
		dependency:   &memstore.DependencyFake{},
		callGraph:    &memstore.CallGraphFake{},
		relations:    &memstore.EntityRelationFake{},
		quality:      &memstore.QualityFake{},
		entitySearch: &memstore.EntitySearchFake{},
	}
}

func (m registerTestReadModel) InsightReader() query.InsightReader { return m.insights }
func (m registerTestReadModel) TraversalReader() query.TraversalReader {
	return m.traversal
}
func (m registerTestReadModel) RawReader() query.RawReader { return m.raw }
func (m registerTestReadModel) NavigationReader() query.NavigationReader {
	return m.navigation
}
func (m registerTestReadModel) DependencyReader() query.DependencyReader {
	return m.dependency
}
func (m registerTestReadModel) CallGraphReader() query.CallGraphReader {
	return m.callGraph
}
func (m registerTestReadModel) EntityRelationReader() query.EntityRelationReader {
	return m.relations
}
func (m registerTestReadModel) QualityReader() query.QualityReader {
	return m.quality
}
func (m registerTestReadModel) EntitySearchReader() query.EntitySearchReader {
	return m.entitySearch
}

func TestRegisterGraphToolsCount(t *testing.T) {
	registry := agent.NewToolRegistry()
	RegisterGraphTools(registry, newRegisterTestReadModel(), nil)

	// We expect exactly 24 registered graph/file tools.
	if got := registry.Len(); got != 24 {
		t.Errorf("expected 24 graph tools, got %d", got)
		for _, name := range registry.Names() {
			t.Logf("  registered: %s", name)
		}
	}
}

func TestToolInterfaceCompliance(t *testing.T) {
	registry := agent.NewToolRegistry()
	RegisterGraphTools(registry, newRegisterTestReadModel(), nil)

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
	RegisterGraphTools(registry, newRegisterTestReadModel(), nil)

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
	RegisterGraphTools(registry, newRegisterTestReadModel(), nil)

	filtered := registry.Filter([]string{"*"})
	if filtered.Len() != registry.Len() {
		t.Errorf("wildcard filter should return all %d tools, got %d", registry.Len(), filtered.Len())
	}
}

func TestToToolInfosBackwardCompatibility(t *testing.T) {
	registry := agent.NewToolRegistry()
	RegisterGraphTools(registry, newRegisterTestReadModel(), nil)

	infos := registry.ToToolInfos()
	if len(infos) != 24 {
		t.Errorf("expected 24 ToolInfos, got %d", len(infos))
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
	RegisterGraphTools(registry, newRegisterTestReadModel(), nil)

	defs := registry.ToToolDefinitions()
	if len(defs) != 24 {
		t.Errorf("expected 24 ToolDefinitions, got %d", len(defs))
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
	RegisterGraphTools(registry, newRegisterTestReadModel(), nil)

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
	if len(graphTools) != 23 {
		t.Errorf("expected 23 graph tools, got %d", len(graphTools))
	}
}
