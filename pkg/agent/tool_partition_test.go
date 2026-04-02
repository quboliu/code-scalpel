package agent

import (
	"context"
	"testing"
)

// mockConcurrentTool is a tool that declares itself concurrency-safe.
type mockConcurrentTool struct{ name string }

func (t *mockConcurrentTool) Name() string                                      { return t.name }
func (t *mockConcurrentTool) Description() string                               { return "mock" }
func (t *mockConcurrentTool) Parameters() []ToolParam                           { return nil }
func (t *mockConcurrentTool) IsReadOnly() bool                                  { return true }
func (t *mockConcurrentTool) IsConcurrencySafe() bool                           { return true }
func (t *mockConcurrentTool) Category() ToolCategory                            { return ToolCategoryGraph }
func (t *mockConcurrentTool) Validate(args map[string]any) error                { return nil }
func (t *mockConcurrentTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	return "ok", nil
}

// mockSerialTool is a tool that is NOT concurrency-safe.
type mockSerialTool struct{ name string }

func (t *mockSerialTool) Name() string                                      { return t.name }
func (t *mockSerialTool) Description() string                               { return "mock" }
func (t *mockSerialTool) Parameters() []ToolParam                           { return nil }
func (t *mockSerialTool) IsReadOnly() bool                                  { return false }
func (t *mockSerialTool) IsConcurrencySafe() bool                           { return false }
func (t *mockSerialTool) Category() ToolCategory                            { return ToolCategoryGraph }
func (t *mockSerialTool) Validate(args map[string]any) error                { return nil }
func (t *mockSerialTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	return "ok", nil
}

func TestPartitionToolCalls_AllConcurrent(t *testing.T) {
	reg := NewToolRegistry()
	reg.MustRegister(&mockConcurrentTool{name: "a"})
	reg.MustRegister(&mockConcurrentTool{name: "b"})
	reg.MustRegister(&mockConcurrentTool{name: "c"})

	toolUses := []ContentBlock{
		{Type: "tool_use", ToolUseID: "1", ToolName: "a"},
		{Type: "tool_use", ToolUseID: "2", ToolName: "b"},
		{Type: "tool_use", ToolUseID: "3", ToolName: "c"},
	}

	batches := PartitionToolCalls(toolUses, reg)
	if len(batches) != 1 {
		t.Fatalf("expected 1 batch, got %d", len(batches))
	}
	if !batches[0].Concurrent {
		t.Error("batch should be concurrent")
	}
	if len(batches[0].Calls) != 3 {
		t.Errorf("batch should have 3 calls, got %d", len(batches[0].Calls))
	}
}

func TestPartitionToolCalls_AllSerial(t *testing.T) {
	reg := NewToolRegistry()
	reg.MustRegister(&mockSerialTool{name: "x"})
	reg.MustRegister(&mockSerialTool{name: "y"})

	toolUses := []ContentBlock{
		{Type: "tool_use", ToolUseID: "1", ToolName: "x"},
		{Type: "tool_use", ToolUseID: "2", ToolName: "y"},
	}

	batches := PartitionToolCalls(toolUses, reg)
	if len(batches) != 2 {
		t.Fatalf("expected 2 batches (each serial tool alone), got %d", len(batches))
	}
	for _, b := range batches {
		if b.Concurrent {
			t.Error("serial tool batch should not be concurrent")
		}
	}
}

func TestPartitionToolCalls_Mixed(t *testing.T) {
	reg := NewToolRegistry()
	reg.MustRegister(&mockConcurrentTool{name: "read1"})
	reg.MustRegister(&mockConcurrentTool{name: "read2"})
	reg.MustRegister(&mockSerialTool{name: "write"})
	reg.MustRegister(&mockConcurrentTool{name: "read3"})

	toolUses := []ContentBlock{
		{Type: "tool_use", ToolUseID: "1", ToolName: "read1"},
		{Type: "tool_use", ToolUseID: "2", ToolName: "read2"},
		{Type: "tool_use", ToolUseID: "3", ToolName: "write"},
		{Type: "tool_use", ToolUseID: "4", ToolName: "read3"},
	}

	batches := PartitionToolCalls(toolUses, reg)

	// Expected: [concurrent: read1,read2] [serial: write] [concurrent: read3]
	if len(batches) != 3 {
		t.Fatalf("expected 3 batches, got %d", len(batches))
	}
	if !batches[0].Concurrent || len(batches[0].Calls) != 2 {
		t.Errorf("batch 0: concurrent=%v, calls=%d", batches[0].Concurrent, len(batches[0].Calls))
	}
	if batches[1].Concurrent || len(batches[1].Calls) != 1 {
		t.Errorf("batch 1: concurrent=%v, calls=%d", batches[1].Concurrent, len(batches[1].Calls))
	}
	if !batches[2].Concurrent || len(batches[2].Calls) != 1 {
		t.Errorf("batch 2: concurrent=%v, calls=%d", batches[2].Concurrent, len(batches[2].Calls))
	}
}

func TestPartitionToolCalls_UnknownTool(t *testing.T) {
	reg := NewToolRegistry()
	// "unknown" is not registered

	toolUses := []ContentBlock{
		{Type: "tool_use", ToolUseID: "1", ToolName: "unknown"},
	}

	batches := PartitionToolCalls(toolUses, reg)
	if len(batches) != 1 {
		t.Fatalf("expected 1 batch, got %d", len(batches))
	}
	// Unknown tools are treated as non-concurrent (safe default)
	if batches[0].Concurrent {
		t.Error("unknown tool should default to serial")
	}
}
