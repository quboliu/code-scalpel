package agent

import (
	"context"
	"testing"
)

// mockSafetyTool implements Tool for safety classifier testing.
type mockSafetyTool struct {
	name     string
	readOnly bool
	category ToolCategory
}

func (t *mockSafetyTool) Name() string                                             { return t.name }
func (t *mockSafetyTool) Description() string                                      { return "" }
func (t *mockSafetyTool) Parameters() []ToolParam                                  { return nil }
func (t *mockSafetyTool) IsReadOnly() bool                                         { return t.readOnly }
func (t *mockSafetyTool) IsConcurrencySafe() bool                                  { return true }
func (t *mockSafetyTool) Category() ToolCategory                                   { return t.category }
func (t *mockSafetyTool) Validate(args map[string]any) error                       { return nil }
func (t *mockSafetyTool) Execute(ctx context.Context, args map[string]any) (any, error) { return nil, nil }

func TestSafetyClassifier_ReadOnlyIsNone(t *testing.T) {
	sc := NewSafetyClassifier()
	tool := &mockSafetyTool{name: "list_packages", readOnly: true, category: ToolCategoryGraph}
	level := sc.Classify("list_packages", tool, map[string]any{"project_id": "abc"})
	if level != RiskNone {
		t.Errorf("expected RiskNone for read-only tool, got %s", level)
	}
}

func TestSafetyClassifier_WriteToolIsLow(t *testing.T) {
	sc := NewSafetyClassifier()
	tool := &mockSafetyTool{name: "persist_artifact", readOnly: false, category: ToolCategoryGeneration}
	level := sc.Classify("persist_artifact", tool, map[string]any{"content": "report"})
	if level != RiskLow {
		t.Errorf("expected RiskLow for write tool, got %s", level)
	}
}

func TestSafetyClassifier_SQLInjectionBlocked(t *testing.T) {
	sc := NewSafetyClassifier()
	tool := &mockSafetyTool{name: "execute_cypher", readOnly: true, category: ToolCategoryGraph}
	args := map[string]any{"query": "MATCH (n) RETURN n; DROP TABLE users"}
	level := sc.Classify("execute_cypher", tool, args)
	if level != RiskBlocked {
		t.Errorf("expected RiskBlocked for SQL injection, got %s", level)
	}
}

func TestSafetyClassifier_PathTraversalBlocked(t *testing.T) {
	sc := NewSafetyClassifier()
	tool := &mockSafetyTool{name: "get_source_code", readOnly: true, category: ToolCategoryFile}
	args := map[string]any{"path": "../../etc/passwd"}
	level := sc.Classify("get_source_code", tool, args)
	if level != RiskBlocked {
		t.Errorf("expected RiskBlocked for path traversal, got %s", level)
	}
}

func TestSafetyClassifier_ShellInjectionBlocked(t *testing.T) {
	sc := NewSafetyClassifier()
	tool := &mockSafetyTool{name: "execute_cypher", readOnly: true, category: ToolCategoryGraph}
	args := map[string]any{"query": "test; rm -rf /"}
	level := sc.Classify("execute_cypher", tool, args)
	if level != RiskBlocked {
		t.Errorf("expected RiskBlocked for shell injection, got %s", level)
	}
}

func TestSafetyClassifier_FutureDeleteToolIsHigh(t *testing.T) {
	sc := NewSafetyClassifier()
	tool := &mockSafetyTool{name: "delete_file", readOnly: false, category: ToolCategoryFile}
	level := sc.Classify("delete_file", tool, map[string]any{"path": "/tmp/test"})
	if level != RiskHigh {
		t.Errorf("expected RiskHigh for delete_file, got %s", level)
	}
}

func TestSafetyClassifier_UnknownWriteToolDefaultsLow(t *testing.T) {
	sc := NewSafetyClassifier()
	tool := &mockSafetyTool{name: "some_new_tool", readOnly: false, category: ToolCategoryMeta}
	level := sc.Classify("some_new_tool", tool, map[string]any{})
	if level != RiskLow {
		t.Errorf("expected RiskLow for unknown write tool, got %s", level)
	}
}

func TestRiskAtLeast(t *testing.T) {
	if !RiskAtLeast(RiskHigh, RiskMedium) {
		t.Error("RiskHigh should be at least RiskMedium")
	}
	if RiskAtLeast(RiskNone, RiskLow) {
		t.Error("RiskNone should NOT be at least RiskLow")
	}
}
