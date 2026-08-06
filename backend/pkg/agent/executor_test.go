package agent

import (
	"context"
	"testing"
	"time"
)

func TestRegistryToolExecutorDispatchesRegistryTool(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&mockConcurrentTool{name: "ping"})
	executor := NewRegistryToolExecutor(registry)

	if got := executor.Registry(); got != registry {
		t.Fatalf("Registry() returned %p, want %p", got, registry)
	}

	typed, out, err := executor.ExecuteTyped(context.Background(), "ping", `{}`)
	if err != nil {
		t.Fatalf("ExecuteTyped returned error: %v", err)
	}
	if typed != "ok" {
		t.Fatalf("typed result = %#v, want ok", typed)
	}
	if out != `"ok"` {
		t.Fatalf("output = %s, want JSON string ok", out)
	}
}

func TestEngineUsesRegistryProviderCapability(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&mockConcurrentTool{name: "ping"})
	executor := NewRegistryToolExecutor(registry)

	providers := NewProviderRegistry()
	if err := providers.Register(ProviderEntry{
		Name:     "mock",
		Provider: &mockLLM{responses: []string{"unused"}},
		Model:    "mock-v1",
	}); err != nil {
		t.Fatalf("register provider: %v", err)
	}

	engine := NewEngineWithRegistry(providers, executor, NewSessionStore(nil), testConfig(30*time.Second))

	if got := engine.ToolRegistry(); got != registry {
		t.Fatalf("engine registry = %p, want executor registry %p", got, registry)
	}
	if _, ok := engine.ToolRegistry().Get("ping"); !ok {
		t.Fatalf("engine registry missing ping tool")
	}
}
