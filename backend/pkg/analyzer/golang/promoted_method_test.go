package golang

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestPromotedMethodGetsFirstClassMethodNode(t *testing.T) {
	root := t.TempDir()
	writeFile(t, root, "go.mod", "module example.com/promoted\n\ngo 1.22\n")
	writeFile(t, root, "base/base.go", `package base

type CommandError struct {
	Code int
}

func (e CommandError) ErrorCodes() []int {
	return []int{e.Code}
}
`)
	writeFile(t, root, "app/error.go", `package app

import "example.com/promoted/base"

type Error struct {
	base.CommandError
}

func (e *Error) Error() string {
	return "wrapped"
}
`)

	result, err := NewSSAAnalyzer().Analyze(context.Background(), root)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}

	promotedID := "method:example.com/promoted/app.Error.ErrorCodes"
	method := findIRNode(result, promotedID)
	if method == nil {
		t.Fatalf("promoted method node %q not found", promotedID)
	}
	if method.GetType() != irv1.NodeType_NODE_TYPE_METHOD {
		t.Fatalf("promoted node type = %s, want METHOD", method.GetType())
	}
	props := method.GetProperties()
	if props["promoted"] != "true" {
		t.Fatalf("promoted property = %q, want true", props["promoted"])
	}
	if props["promoted_from"] != "example.com/promoted/base.CommandError.ErrorCodes" {
		t.Fatalf("promoted_from = %q", props["promoted_from"])
	}
	if props["promoted_from_id"] != "method:example.com/promoted/base.CommandError.ErrorCodes" {
		t.Fatalf("promoted_from_id = %q", props["promoted_from_id"])
	}
	if method.GetLocation() != nil {
		t.Fatalf("promoted method should not claim a local declaration location: %+v", method.GetLocation())
	}

	bbID := "bb:method:example.com/promoted/app.Error.ErrorCodes:0"
	if findIRNode(result, bbID) == nil {
		t.Fatalf("promoted method basic block %q not found", bbID)
	}
	if !hasIREdge(result, promotedID, bbID, irv1.EdgeType_EDGE_TYPE_CONTAINS) {
		t.Fatalf("promoted method entry CONTAINS edge %q -> %q not found", promotedID, bbID)
	}
	assertNoDanglingEdges(t, result)
}

func writeFile(t *testing.T, root, rel, content string) {
	t.Helper()
	path := filepath.Join(root, rel)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatalf("mkdir %s: %v", filepath.Dir(path), err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatalf("write %s: %v", rel, err)
	}
}

func findIRNode(result *irv1.AnalysisResult, id string) *irv1.Node {
	for _, node := range result.GetNodes() {
		if node.GetId() == id {
			return node
		}
	}
	return nil
}

func hasIREdge(result *irv1.AnalysisResult, source, target string, typ irv1.EdgeType) bool {
	for _, edge := range result.GetEdges() {
		if edge.GetSourceId() == source && edge.GetTargetId() == target && edge.GetType() == typ {
			return true
		}
	}
	return false
}

func assertNoDanglingEdges(t *testing.T, result *irv1.AnalysisResult) {
	t.Helper()
	nodes := make(map[string]bool, len(result.GetNodes()))
	for _, node := range result.GetNodes() {
		nodes[node.GetId()] = true
	}
	for _, edge := range result.GetEdges() {
		if !nodes[edge.GetSourceId()] {
			t.Fatalf("dangling edge source: type=%s source=%q target=%q", edge.GetType(), edge.GetSourceId(), edge.GetTargetId())
		}
		if !nodes[edge.GetTargetId()] {
			t.Fatalf("dangling edge target: type=%s source=%q target=%q", edge.GetType(), edge.GetSourceId(), edge.GetTargetId())
		}
	}
}
