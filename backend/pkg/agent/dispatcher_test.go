package agent

import (
	"context"
	"testing"
)

func TestToolDispatcher_Clone(t *testing.T) {
	reg := NewToolRegistry()
	reg.MustRegister(&mockConcurrentTool{name: "test"})

	d := NewToolDispatcher(reg)
	d.Use(&LoggingMiddleware{})

	clone := d.Clone()

	// Clone should have same middleware count
	if len(clone.middlewares) != 1 {
		t.Errorf("clone middlewares: got %d, want 1", len(clone.middlewares))
	}

	// Adding to clone should not affect original
	clone.Use(&LoggingMiddleware{})
	if len(d.middlewares) != 1 {
		t.Error("adding to clone affected original")
	}
	if len(clone.middlewares) != 2 {
		t.Error("clone should have 2 middlewares after add")
	}
}

func TestToolDispatcher_DispatchWithMiddleware(t *testing.T) {
	reg := NewToolRegistry()
	reg.MustRegister(&mockConcurrentTool{name: "test_tool"})

	var beforeCalled, afterCalled bool
	mw := &testMiddleware{
		beforeFn: func(ctx context.Context, name string, args map[string]any) error {
			beforeCalled = true
			return nil
		},
		afterFn: func(ctx context.Context, name string, args map[string]any, result any, err error) (any, error) {
			afterCalled = true
			return result, err
		},
	}

	d := NewToolDispatcher(reg)
	d.Use(mw)

	result, err := d.Dispatch(context.Background(), "test_tool", map[string]any{})
	if err != nil {
		t.Fatalf("dispatch error: %v", err)
	}
	if result != "ok" {
		t.Errorf("result: got %v, want ok", result)
	}
	if !beforeCalled {
		t.Error("before middleware not called")
	}
	if !afterCalled {
		t.Error("after middleware not called")
	}
}

type testMiddleware struct {
	beforeFn func(ctx context.Context, name string, args map[string]any) error
	afterFn  func(ctx context.Context, name string, args map[string]any, result any, err error) (any, error)
}

func (m *testMiddleware) Before(ctx context.Context, name string, args map[string]any) error {
	if m.beforeFn != nil {
		return m.beforeFn(ctx, name, args)
	}
	return nil
}

func (m *testMiddleware) After(ctx context.Context, name string, args map[string]any, result any, err error) (any, error) {
	if m.afterFn != nil {
		return m.afterFn(ctx, name, args, result, err)
	}
	return result, err
}
