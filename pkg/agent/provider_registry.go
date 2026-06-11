package agent

import (
	"fmt"
	"sync"
)

// Component name constants for provider bindings.
const (
	ComponentLoop        = "loop"
	ComponentSynthesizer = "synthesizer"
	ComponentEvaluator   = "evaluator"
	ComponentRelay       = "relay"
)

// AllComponents lists all bindable engine components.
var AllComponents = []string{
	ComponentLoop, ComponentSynthesizer, ComponentEvaluator, ComponentRelay,
}

// ProviderEntry is a registered LLM provider with metadata.
type ProviderEntry struct {
	Name              string             `json:"name"`
	Provider          CompletionProvider `json:"-"`
	Model             string             `json:"model"`
	Priority          int                `json:"priority"`
	ContextWindowSize int                `json:"context_window_size,omitempty"` // 0 = use default
}

// ProviderRegistry manages multiple LLM providers and per-component bindings.
type ProviderRegistry struct {
	mu              sync.RWMutex
	entries         map[string]*ProviderEntry
	bindings        map[string]string // component → provider name
	toolRoutes      map[string]string // tool name → provider name (Per-Tool routing)
	defaultProvider string
}

// NewProviderRegistry creates an empty registry.
func NewProviderRegistry() *ProviderRegistry {
	return &ProviderRegistry{
		entries:    make(map[string]*ProviderEntry),
		bindings:   make(map[string]string),
		toolRoutes: make(map[string]string),
	}
}

// Register adds a provider to the registry.
// Returns an error if the name is duplicate, the provider is nil, or the
// provider does not implement ChatCompletionProvider with SupportsToolUse()=true.
// tool_use support is a hard requirement: non-tool_use providers cannot be
// registered because there is no longer a non-tool_use execution path (M0 D1).
func (r *ProviderRegistry) Register(entry ProviderEntry) error {
	if entry.Name == "" {
		return fmt.Errorf("provider name must not be empty")
	}
	if entry.Provider == nil {
		return fmt.Errorf("provider instance must not be nil")
	}
	// Hard requirement: provider must support native tool_use.
	// Providers that only implement CompletionProvider (no ChatComplete / SupportsToolUse)
	// are rejected here, before they can be wired into any component.
	chatP, ok := entry.Provider.(ChatCompletionProvider)
	if !ok || !chatP.SupportsToolUse() {
		return fmt.Errorf("provider %q (model: %s) 不支持 tool_use，已不受支持；请配置支持 native tool_use 的 LLM provider（如 Claude、DeepSeek）",
			entry.Name, entry.Model)
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, exists := r.entries[entry.Name]; exists {
		return fmt.Errorf("provider %q already registered", entry.Name)
	}
	e := entry // copy
	r.entries[entry.Name] = &e
	// Auto-set default if this is the first provider
	if r.defaultProvider == "" {
		r.defaultProvider = entry.Name
	}
	return nil
}

// Get returns a provider by name.
func (r *ProviderRegistry) Get(name string) (*ProviderEntry, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	e, ok := r.entries[name]
	if !ok {
		return nil, fmt.Errorf("provider %q not found", name)
	}
	return e, nil
}

// ForComponent returns the provider bound to a component, falling back to the default provider.
func (r *ProviderRegistry) ForComponent(component string) (*ProviderEntry, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	// Check component-specific binding first
	if name, ok := r.bindings[component]; ok && name != "" {
		if e, exists := r.entries[name]; exists {
			return e, nil
		}
	}
	// Fall back to default
	if r.defaultProvider == "" {
		return nil, fmt.Errorf("no default provider set")
	}
	e, ok := r.entries[r.defaultProvider]
	if !ok {
		return nil, fmt.Errorf("default provider %q not found", r.defaultProvider)
	}
	return e, nil
}

// SetBinding assigns a provider to a component. Provider must already be registered.
func (r *ProviderRegistry) SetBinding(component, providerName string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.entries[providerName]; !ok {
		return fmt.Errorf("provider %q not registered", providerName)
	}
	r.bindings[component] = providerName
	return nil
}

// Bindings returns a snapshot of all component→provider bindings.
// Components without explicit binding are reported as the default provider.
func (r *ProviderRegistry) Bindings() map[string]string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	result := make(map[string]string, len(AllComponents))
	for _, comp := range AllComponents {
		if name, ok := r.bindings[comp]; ok && name != "" {
			result[comp] = name
		} else {
			result[comp] = r.defaultProvider
		}
	}
	return result
}

// List returns all registered providers sorted by priority.
func (r *ProviderRegistry) List() []ProviderEntry {
	r.mu.RLock()
	defer r.mu.RUnlock()
	result := make([]ProviderEntry, 0, len(r.entries))
	for _, e := range r.entries {
		result = append(result, *e)
	}
	return result
}

// SetDefault sets the default provider. Must already be registered.
func (r *ProviderRegistry) SetDefault(name string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.entries[name]; !ok {
		return fmt.Errorf("provider %q not registered", name)
	}
	r.defaultProvider = name
	return nil
}

// Default returns the default provider name.
func (r *ProviderRegistry) Default() string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.defaultProvider
}

// Len returns the number of registered providers.
func (r *ProviderRegistry) Len() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return len(r.entries)
}

// ProviderInfo is a JSON-friendly summary of a registered provider.
type ProviderInfo struct {
	Name              string `json:"name"`
	Model             string `json:"model"`
	Available         bool   `json:"available"`
	SupportsToolUse   bool   `json:"supports_tool_use"`
	SupportsStreaming bool   `json:"supports_streaming"`
	Priority          int    `json:"priority"`
	ContextWindowSize int    `json:"context_window_size,omitempty"`
}

// Info returns a JSON-friendly summary of all providers.
func (r *ProviderRegistry) Info() []ProviderInfo {
	r.mu.RLock()
	defer r.mu.RUnlock()
	result := make([]ProviderInfo, 0, len(r.entries))
	for _, e := range r.entries {
		info := ProviderInfo{
			Name:              e.Name,
			Model:             e.Model,
			Available:         e.Provider.Available(),
			Priority:          e.Priority,
			ContextWindowSize: e.ContextWindowSize,
		}
		if chatP, ok := e.Provider.(ChatCompletionProvider); ok {
			info.SupportsToolUse = chatP.SupportsToolUse()
		}
		if streamP, ok := e.Provider.(StreamingChatCompletionProvider); ok {
			info.SupportsStreaming = streamP.SupportsStreaming()
		}
		result = append(result, info)
	}
	return result
}

// BindingDetail is a JSON-friendly view of a component's binding.
type BindingDetail struct {
	Provider string `json:"provider"`
	Model    string `json:"model"`
}

// BindingDetails returns a map of component→BindingDetail for API responses.
func (r *ProviderRegistry) BindingDetails() map[string]BindingDetail {
	r.mu.RLock()
	defer r.mu.RUnlock()
	result := make(map[string]BindingDetail, len(AllComponents))
	for _, comp := range AllComponents {
		name := r.defaultProvider
		if bound, ok := r.bindings[comp]; ok && bound != "" {
			name = bound
		}
		if e, ok := r.entries[name]; ok {
			result[comp] = BindingDetail{Provider: e.Name, Model: e.Model}
		}
	}
	return result
}

// --- Per-Tool LLM Routing ---

// ForTool returns the provider routed for a specific tool.
// Priority: tool route > default provider.
func (r *ProviderRegistry) ForTool(toolName string) (*ProviderEntry, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	if name, ok := r.toolRoutes[toolName]; ok && name != "" {
		if e, exists := r.entries[name]; exists {
			return e, nil
		}
	}
	// Fall back to default
	if r.defaultProvider == "" {
		return nil, fmt.Errorf("no default provider set")
	}
	e, ok := r.entries[r.defaultProvider]
	if !ok {
		return nil, fmt.Errorf("default provider %q not found", r.defaultProvider)
	}
	return e, nil
}

// SetToolRoute assigns a provider to a specific tool. Provider must be registered.
func (r *ProviderRegistry) SetToolRoute(toolName, providerName string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, ok := r.entries[providerName]; !ok {
		return fmt.Errorf("provider %q not registered", providerName)
	}
	r.toolRoutes[toolName] = providerName
	return nil
}

// RemoveToolRoute removes a tool-specific route (tool falls back to default).
func (r *ProviderRegistry) RemoveToolRoute(toolName string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.toolRoutes, toolName)
}

// ToolRoutes returns a snapshot of all tool→provider routes.
func (r *ProviderRegistry) ToolRoutes() map[string]string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	result := make(map[string]string, len(r.toolRoutes))
	for k, v := range r.toolRoutes {
		result[k] = v
	}
	return result
}

// ToolRouteDetails returns JSON-friendly route details with provider and model.
func (r *ProviderRegistry) ToolRouteDetails() map[string]BindingDetail {
	r.mu.RLock()
	defer r.mu.RUnlock()
	result := make(map[string]BindingDetail, len(r.toolRoutes))
	for tool, provName := range r.toolRoutes {
		if e, ok := r.entries[provName]; ok {
			result[tool] = BindingDetail{Provider: e.Name, Model: e.Model}
		}
	}
	return result
}
