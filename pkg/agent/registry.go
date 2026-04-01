package agent

import (
	"fmt"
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
