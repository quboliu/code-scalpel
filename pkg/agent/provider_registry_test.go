package agent

import (
	"context"
	"testing"
)

// stubProvider is a minimal CompletionProvider for testing.
type stubProvider struct {
	name string
}

func (s *stubProvider) Name() string       { return s.name }
func (s *stubProvider) Available() bool    { return true }
func (s *stubProvider) Complete(ctx context.Context, req CompletionRequest) (*CompletionResult, error) {
	return &CompletionResult{Content: "stub"}, nil
}

func TestProviderRegistry_RegisterAndGet(t *testing.T) {
	reg := NewProviderRegistry()

	err := reg.Register(ProviderEntry{
		Name:     "test-provider",
		Provider: &stubProvider{name: "test-provider"},
		Model:    "test-model",
		Priority: 0,
	})
	if err != nil {
		t.Fatalf("Register failed: %v", err)
	}

	entry, err := reg.Get("test-provider")
	if err != nil {
		t.Fatalf("Get failed: %v", err)
	}
	if entry.Name != "test-provider" {
		t.Errorf("expected name 'test-provider', got %q", entry.Name)
	}
	if entry.Model != "test-model" {
		t.Errorf("expected model 'test-model', got %q", entry.Model)
	}
}

func TestProviderRegistry_DuplicateRegister(t *testing.T) {
	reg := NewProviderRegistry()
	p := &stubProvider{name: "dup"}
	_ = reg.Register(ProviderEntry{Name: "dup", Provider: p, Model: "m"})
	err := reg.Register(ProviderEntry{Name: "dup", Provider: p, Model: "m"})
	if err == nil {
		t.Fatal("expected error on duplicate register")
	}
}

func TestProviderRegistry_AutoDefault(t *testing.T) {
	reg := NewProviderRegistry()
	_ = reg.Register(ProviderEntry{
		Name: "first", Provider: &stubProvider{name: "first"}, Model: "m1",
	})
	_ = reg.Register(ProviderEntry{
		Name: "second", Provider: &stubProvider{name: "second"}, Model: "m2",
	})

	if reg.Default() != "first" {
		t.Errorf("expected default 'first', got %q", reg.Default())
	}
}

func TestProviderRegistry_ForComponent(t *testing.T) {
	reg := NewProviderRegistry()
	_ = reg.Register(ProviderEntry{
		Name: "default-p", Provider: &stubProvider{name: "default-p"}, Model: "m1",
	})
	_ = reg.Register(ProviderEntry{
		Name: "special-p", Provider: &stubProvider{name: "special-p"}, Model: "m2",
	})

	// No binding → returns default
	entry, err := reg.ForComponent(ComponentPlanner)
	if err != nil {
		t.Fatalf("ForComponent failed: %v", err)
	}
	if entry.Name != "default-p" {
		t.Errorf("expected default-p, got %q", entry.Name)
	}

	// Set explicit binding
	err = reg.SetBinding(ComponentPlanner, "special-p")
	if err != nil {
		t.Fatalf("SetBinding failed: %v", err)
	}
	entry, err = reg.ForComponent(ComponentPlanner)
	if err != nil {
		t.Fatalf("ForComponent after binding failed: %v", err)
	}
	if entry.Name != "special-p" {
		t.Errorf("expected special-p, got %q", entry.Name)
	}

	// Other components still use default
	entry, err = reg.ForComponent(ComponentLoop)
	if err != nil {
		t.Fatalf("ForComponent(loop) failed: %v", err)
	}
	if entry.Name != "default-p" {
		t.Errorf("expected default-p for loop, got %q", entry.Name)
	}
}

func TestProviderRegistry_SetBindingNotRegistered(t *testing.T) {
	reg := NewProviderRegistry()
	err := reg.SetBinding(ComponentLoop, "nonexistent")
	if err == nil {
		t.Fatal("expected error when binding to unregistered provider")
	}
}

func TestProviderRegistry_Bindings(t *testing.T) {
	reg := NewProviderRegistry()
	_ = reg.Register(ProviderEntry{
		Name: "p1", Provider: &stubProvider{name: "p1"}, Model: "m1",
	})
	_ = reg.Register(ProviderEntry{
		Name: "p2", Provider: &stubProvider{name: "p2"}, Model: "m2",
	})
	_ = reg.SetBinding(ComponentSynthesizer, "p2")

	bindings := reg.Bindings()
	if bindings[ComponentSynthesizer] != "p2" {
		t.Errorf("expected synthesizer bound to p2, got %q", bindings[ComponentSynthesizer])
	}
	if bindings[ComponentLoop] != "p1" {
		t.Errorf("expected loop defaulting to p1, got %q", bindings[ComponentLoop])
	}
}

func TestProviderRegistry_List(t *testing.T) {
	reg := NewProviderRegistry()
	_ = reg.Register(ProviderEntry{
		Name: "a", Provider: &stubProvider{name: "a"}, Model: "m",
	})
	_ = reg.Register(ProviderEntry{
		Name: "b", Provider: &stubProvider{name: "b"}, Model: "m",
	})

	list := reg.List()
	if len(list) != 2 {
		t.Errorf("expected 2 providers, got %d", len(list))
	}
}

func TestProviderRegistry_Len(t *testing.T) {
	reg := NewProviderRegistry()
	if reg.Len() != 0 {
		t.Errorf("expected 0, got %d", reg.Len())
	}
	_ = reg.Register(ProviderEntry{
		Name: "x", Provider: &stubProvider{name: "x"}, Model: "m",
	})
	if reg.Len() != 1 {
		t.Errorf("expected 1, got %d", reg.Len())
	}
}

func TestProviderRegistry_EmptyName(t *testing.T) {
	reg := NewProviderRegistry()
	err := reg.Register(ProviderEntry{Provider: &stubProvider{name: "x"}, Model: "m"})
	if err == nil {
		t.Fatal("expected error for empty name")
	}
}

func TestProviderRegistry_NilProvider(t *testing.T) {
	reg := NewProviderRegistry()
	err := reg.Register(ProviderEntry{Name: "x", Model: "m"})
	if err == nil {
		t.Fatal("expected error for nil provider")
	}
}

// --- Per-Tool LLM Routing Tests ---

func TestProviderRegistry_ForTool(t *testing.T) {
	reg := NewProviderRegistry()
	_ = reg.Register(ProviderEntry{
		Name: "default-p", Provider: &stubProvider{name: "default-p"}, Model: "m1",
	})
	_ = reg.Register(ProviderEntry{
		Name: "gen-p", Provider: &stubProvider{name: "gen-p"}, Model: "m2",
	})

	// No route → returns default
	entry, err := reg.ForTool("generate_with_template")
	if err != nil {
		t.Fatalf("ForTool failed: %v", err)
	}
	if entry.Name != "default-p" {
		t.Errorf("expected default-p, got %q", entry.Name)
	}

	// Set route
	err = reg.SetToolRoute("generate_with_template", "gen-p")
	if err != nil {
		t.Fatalf("SetToolRoute failed: %v", err)
	}
	entry, err = reg.ForTool("generate_with_template")
	if err != nil {
		t.Fatalf("ForTool after route failed: %v", err)
	}
	if entry.Name != "gen-p" {
		t.Errorf("expected gen-p, got %q", entry.Name)
	}

	// Other tools still use default
	entry, err = reg.ForTool("search_entities")
	if err != nil {
		t.Fatalf("ForTool(search_entities) failed: %v", err)
	}
	if entry.Name != "default-p" {
		t.Errorf("expected default-p, got %q", entry.Name)
	}
}

func TestProviderRegistry_SetToolRouteNotRegistered(t *testing.T) {
	reg := NewProviderRegistry()
	err := reg.SetToolRoute("some_tool", "nonexistent")
	if err == nil {
		t.Fatal("expected error when routing to unregistered provider")
	}
}

func TestProviderRegistry_RemoveToolRoute(t *testing.T) {
	reg := NewProviderRegistry()
	_ = reg.Register(ProviderEntry{
		Name: "p1", Provider: &stubProvider{name: "p1"}, Model: "m1",
	})
	_ = reg.Register(ProviderEntry{
		Name: "p2", Provider: &stubProvider{name: "p2"}, Model: "m2",
	})
	_ = reg.SetToolRoute("my_tool", "p2")

	reg.RemoveToolRoute("my_tool")

	entry, _ := reg.ForTool("my_tool")
	if entry.Name != "p1" {
		t.Errorf("after removal expected default p1, got %q", entry.Name)
	}
}

func TestProviderRegistry_ToolRoutes(t *testing.T) {
	reg := NewProviderRegistry()
	_ = reg.Register(ProviderEntry{
		Name: "p1", Provider: &stubProvider{name: "p1"}, Model: "m1",
	})
	_ = reg.SetToolRoute("tool_a", "p1")
	_ = reg.SetToolRoute("tool_b", "p1")

	routes := reg.ToolRoutes()
	if len(routes) != 2 {
		t.Errorf("expected 2 routes, got %d", len(routes))
	}
	if routes["tool_a"] != "p1" {
		t.Errorf("expected tool_a → p1, got %q", routes["tool_a"])
	}
}
