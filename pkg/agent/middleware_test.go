package agent

import (
	"context"
	"fmt"
	"testing"
)

// trackingMiddleware records calls for testing.
type trackingMiddleware struct {
	beforeCalls []string
	afterCalls  []string
	blockTool   string // If set, Before returns error for this tool
}

func (m *trackingMiddleware) Before(_ context.Context, toolName string, _ map[string]any) error {
	m.beforeCalls = append(m.beforeCalls, toolName)
	if m.blockTool == toolName {
		return fmt.Errorf("tool %s blocked by middleware", toolName)
	}
	return nil
}

func (m *trackingMiddleware) After(_ context.Context, toolName string, _ map[string]any, result any, err error) (any, error) {
	m.afterCalls = append(m.afterCalls, toolName)
	return result, err
}

// simpleTool implements Tool for testing dispatcher.
type simpleTool struct {
	name   string
	result any
	err    error
}

func (t *simpleTool) Name() string                    { return t.name }
func (t *simpleTool) Description() string             { return "test tool" }
func (t *simpleTool) Parameters() []ToolParam         { return nil }
func (t *simpleTool) IsReadOnly() bool                { return true }
func (t *simpleTool) IsConcurrencySafe() bool         { return true }
func (t *simpleTool) Category() ToolCategory          { return ToolCategoryMeta }
func (t *simpleTool) Validate(_ map[string]any) error { return nil }
func (t *simpleTool) Execute(_ context.Context, _ map[string]any) (any, error) {
	return t.result, t.err
}

func TestToolDispatcher_BasicDispatch(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&simpleTool{name: "test_tool", result: "ok"})

	dispatcher := NewToolDispatcher(registry)
	result, err := dispatcher.Dispatch(context.Background(), "test_tool", nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if result != "ok" {
		t.Errorf("expected result=ok, got %v", result)
	}
}

func TestToolDispatcher_UnknownTool(t *testing.T) {
	registry := NewToolRegistry()
	dispatcher := NewToolDispatcher(registry)

	_, err := dispatcher.Dispatch(context.Background(), "nonexistent", nil)
	if err == nil {
		t.Fatal("expected error for unknown tool")
	}
}

func TestToolDispatcher_MiddlewareChain(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&simpleTool{name: "my_tool", result: "data"})

	mw1 := &trackingMiddleware{}
	mw2 := &trackingMiddleware{}

	dispatcher := NewToolDispatcher(registry)
	dispatcher.Use(mw1)
	dispatcher.Use(mw2)

	result, err := dispatcher.Dispatch(context.Background(), "my_tool", nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if result != "data" {
		t.Errorf("expected result=data, got %v", result)
	}

	// Both middlewares should have been called
	if len(mw1.beforeCalls) != 1 || mw1.beforeCalls[0] != "my_tool" {
		t.Errorf("mw1 before not called correctly: %v", mw1.beforeCalls)
	}
	if len(mw2.beforeCalls) != 1 || mw2.beforeCalls[0] != "my_tool" {
		t.Errorf("mw2 before not called correctly: %v", mw2.beforeCalls)
	}
	// After hooks run in reverse order
	if len(mw1.afterCalls) != 1 || len(mw2.afterCalls) != 1 {
		t.Errorf("after hooks not called: mw1=%v mw2=%v", mw1.afterCalls, mw2.afterCalls)
	}
}

func TestToolDispatcher_MiddlewareBlocks(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&simpleTool{name: "blocked_tool", result: "should not reach"})

	mw := &trackingMiddleware{blockTool: "blocked_tool"}
	dispatcher := NewToolDispatcher(registry)
	dispatcher.Use(mw)

	_, err := dispatcher.Dispatch(context.Background(), "blocked_tool", nil)
	if err == nil {
		t.Fatal("expected error from blocking middleware")
	}
}

func TestToolDispatcher_ToolError(t *testing.T) {
	registry := NewToolRegistry()
	registry.MustRegister(&simpleTool{name: "failing_tool", err: fmt.Errorf("db connection failed")})

	mw := &trackingMiddleware{}
	dispatcher := NewToolDispatcher(registry)
	dispatcher.Use(mw)

	_, err := dispatcher.Dispatch(context.Background(), "failing_tool", nil)
	if err == nil {
		t.Fatal("expected tool error")
	}
	// After hook should still be called even on error
	if len(mw.afterCalls) != 1 {
		t.Errorf("after hook should be called on error: %v", mw.afterCalls)
	}
}
