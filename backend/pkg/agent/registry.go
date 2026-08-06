package agent

import (
	"fmt"
	"strings"
	"sync"
)

// ToolRegistry manages the registration and lookup of all available tools.
// It is thread-safe and preserves registration order.
type ToolRegistry struct {
	mu    sync.RWMutex
	tools map[string]Tool
	order []string
}

// NewToolRegistry creates an empty tool registry.
func NewToolRegistry() *ToolRegistry {
	return &ToolRegistry{
		tools: make(map[string]Tool),
	}
}

// Register adds a tool to the registry. Returns an error if a tool
// with the same name is already registered.
func (r *ToolRegistry) Register(tool Tool) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	name := tool.Name()
	if _, exists := r.tools[name]; exists {
		return fmt.Errorf("tool already registered: %s", name)
	}
	r.tools[name] = tool
	r.order = append(r.order, name)
	return nil
}

// MustRegister is like Register but panics on error.
func (r *ToolRegistry) MustRegister(tool Tool) {
	if err := r.Register(tool); err != nil {
		panic(err)
	}
}

// Get returns a tool by name.
func (r *ToolRegistry) Get(name string) (Tool, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	t, ok := r.tools[name]
	return t, ok
}

// ResultPromptRetention returns a registered tool's prompt-retention
// capability. Unknown tools return the fail-safe raw-full value with ok=false.
func (r *ToolRegistry) ResultPromptRetention(name string) (retention ToolResultPromptRetention, ok bool) {
	tool, ok := r.Get(name)
	if !ok {
		return ToolResultPromptRetentionRawFull, false
	}
	return ResultPromptRetentionFor(tool), true
}

// List returns all registered tools in registration order.
func (r *ToolRegistry) List() []Tool {
	r.mu.RLock()
	defer r.mu.RUnlock()

	result := make([]Tool, 0, len(r.order))
	for _, name := range r.order {
		result = append(result, r.tools[name])
	}
	return result
}

// Names returns all registered tool names in registration order.
func (r *ToolRegistry) Names() []string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]string, len(r.order))
	copy(out, r.order)
	return out
}

// Len returns the number of registered tools.
func (r *ToolRegistry) Len() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return len(r.tools)
}

// ListByCategory returns tools filtered by category, preserving registration order.
func (r *ToolRegistry) ListByCategory(cat ToolCategory) []Tool {
	r.mu.RLock()
	defer r.mu.RUnlock()

	var result []Tool
	for _, name := range r.order {
		if t := r.tools[name]; t.Category() == cat {
			result = append(result, t)
		}
	}
	return result
}

// Filter returns a new registry containing only the named tools.
// Unknown names are silently ignored.
func (r *ToolRegistry) Filter(allowed []string) *ToolRegistry {
	r.mu.RLock()
	defer r.mu.RUnlock()

	allowSet := make(map[string]bool, len(allowed))
	for _, name := range allowed {
		if name == "*" {
			// Wildcard: return a copy of this registry
			clone := NewToolRegistry()
			for _, n := range r.order {
				clone.tools[n] = r.tools[n]
				clone.order = append(clone.order, n)
			}
			return clone
		}
		allowSet[name] = true
	}

	filtered := NewToolRegistry()
	for _, name := range r.order {
		if allowSet[name] {
			filtered.tools[name] = r.tools[name]
			filtered.order = append(filtered.order, name)
		}
	}
	return filtered
}

// ToToolInfos converts all tools to the legacy ToolInfo format.
func (r *ToolRegistry) ToToolInfos() []ToolInfo {
	tools := r.List()
	infos := make([]ToolInfo, len(tools))
	for i, t := range tools {
		infos[i] = ToolToInfo(t)
	}
	return infos
}

// ToToolDefinitions converts all tools to the LLM tool_use API format.
func (r *ToolRegistry) ToToolDefinitions() []ToolDefinition {
	tools := r.List()
	defs := make([]ToolDefinition, len(tools))
	for i, t := range tools {
		defs[i] = ToolToDefinition(t)
	}
	return defs
}

// ToToolDefinitionsWithDefer returns core tool definitions (non-deferred)
// and a list of deferred tool names. When deferred tools exist, a synthetic
// "tool_search" tool is appended to the core list.
func (r *ToolRegistry) ToToolDefinitionsWithDefer() (core []ToolDefinition, deferredNames []string) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	for _, name := range r.order {
		tool := r.tools[name]
		if dt, ok := tool.(DeferrableTool); ok && dt.ShouldDefer() {
			deferredNames = append(deferredNames, name)
			continue
		}
		core = append(core, ToolToDefinition(tool))
	}

	if len(deferredNames) > 0 {
		core = append(core, ToolDefinition{
			Name: "tool_search",
			Description: fmt.Sprintf(
				"按关键词搜索更多可用工具。当前已加载 %d 个核心工具，另有 %d 个工具可通过搜索发现。",
				len(core), len(deferredNames)),
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"query": map[string]any{
						"type":        "string",
						"description": "搜索关键词（如：循环依赖、复杂度、接口实现）",
					},
				},
				"required": []string{"query"},
			},
		})
	}

	return core, deferredNames
}

// SearchDeferred searches deferred tools by keyword and returns matching definitions.
func (r *ToolRegistry) SearchDeferred(deferredNames []string, query string) []ToolDefinition {
	r.mu.RLock()
	defer r.mu.RUnlock()

	query = strings.ToLower(query)
	var matches []ToolDefinition

	for _, name := range deferredNames {
		tool, ok := r.tools[name]
		if !ok {
			continue
		}

		nameMatch := strings.Contains(strings.ToLower(name), query)
		descMatch := strings.Contains(strings.ToLower(tool.Description()), query)
		hintMatch := false
		if dt, ok := tool.(DeferrableTool); ok {
			hintMatch = strings.Contains(strings.ToLower(dt.SearchHint()), query)
		}

		if nameMatch || descMatch || hintMatch {
			matches = append(matches, ToolToDefinition(tool))
		}
	}
	return matches
}
