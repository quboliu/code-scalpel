package treesitter

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestFallbackObservabilityJavaAndPython(t *testing.T) {
	tests := []struct {
		name     string
		fileName string
		source   string
		analyzer interface {
			Analyze(context.Context, string) (*irv1.AnalysisResult, error)
		}
	}{
		{
			name:     "java",
			fileName: "src/main/java/demo/Service.java",
			source: `package demo;

public class Service {
  public void run() {}
}
`,
			analyzer: NewJavaAnalyzer(),
		},
		{
			name:     "python",
			fileName: "service.py",
			source: `class Service:
    def run(self):
        pass

def make():
    return Service()
`,
			analyzer: NewPythonAnalyzer(),
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			root := t.TempDir()
			writeSourceFile(t, root, tt.fileName, tt.source)

			result, err := tt.analyzer.Analyze(context.Background(), root)
			if err != nil {
				t.Fatalf("Analyze() error = %v", err)
			}

			if result.GetAnalyzerVersion() == "" {
				t.Fatal("AnalyzerVersion is empty")
			}
			if result.GetAnalyzedAt() == nil {
				t.Fatal("AnalyzedAt is nil")
			}
			if result.GetMetrics() == nil {
				t.Fatal("Metrics is nil")
			}
			if result.GetMetrics().GetTotalNodes() != int64(len(result.GetNodes())) {
				t.Fatalf("TotalNodes = %d, want len(nodes) %d", result.GetMetrics().GetTotalNodes(), len(result.GetNodes()))
			}
			if result.GetMetrics().GetTotalEdges() != int64(len(result.GetEdges())) {
				t.Fatalf("TotalEdges = %d, want len(edges) %d", result.GetMetrics().GetTotalEdges(), len(result.GetEdges()))
			}
			if result.GetMetrics().GetNodesByType()["FILE"] == 0 {
				t.Fatalf("NodesByType[FILE] = 0, want FILE node present")
			}
			if result.GetMetrics().GetEdgesByType()["DECLARES"] == 0 {
				t.Fatalf("EdgesByType[DECLARES] = 0, want DECLARES edge present")
			}

			fileID := findFirstNodeIDByType(result.GetNodes(), irv1.NodeType_NODE_TYPE_FILE)
			if fileID == "" {
				t.Fatal("FILE node not found")
			}
			declares := findEdgeFrom(result.GetEdges(), fileID, irv1.EdgeType_EDGE_TYPE_DECLARES)
			if declares == nil {
				t.Fatalf("FILE node %s has no DECLARES edge", fileID)
			}
			if declares.GetProperties()["provenance"] == "" {
				t.Fatalf("DECLARES edge provenance missing: %#v", declares.GetProperties())
			}
			if declares.GetProperties()["confidence"] == "" {
				t.Fatalf("DECLARES edge confidence missing: %#v", declares.GetProperties())
			}
			if declares.GetProperties()["resolution"] == "" {
				t.Fatalf("DECLARES edge resolution missing: %#v", declares.GetProperties())
			}
		})
	}
}

func TestCAnalyzerScopedIDsDoNotMergeSameNamedTypedefs(t *testing.T) {
	root := t.TempDir()
	writeSourceFile(t, root, "src/a.h", "typedef int status_t;\n")
	writeSourceFile(t, root, "include/b.h", "typedef unsigned status_t;\n")

	result, err := NewCAnalyzer().Analyze(context.Background(), root)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}

	var typedefIDs []string
	seen := map[string]bool{}
	for _, node := range result.GetNodes() {
		if node.GetType() != irv1.NodeType_NODE_TYPE_TYPE_ALIAS {
			continue
		}
		typedefIDs = append(typedefIDs, node.GetId())
		if seen[node.GetId()] {
			t.Fatalf("duplicate typedef node id %q", node.GetId())
		}
		seen[node.GetId()] = true
	}
	if len(typedefIDs) != 2 {
		t.Fatalf("typedef nodes = %d, want 2; ids=%v", len(typedefIDs), typedefIDs)
	}
}

func TestCppAnalyzerScopedIDsDoNotMergeSameNamedNamespaces(t *testing.T) {
	root := t.TempDir()
	writeSourceFile(t, root, "src/a.cpp", "namespace demo { class A {}; }\n")
	writeSourceFile(t, root, "src/b.cpp", "namespace demo { class B {}; }\n")

	result, err := NewCppAnalyzer().Analyze(context.Background(), root)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}

	namespaceIDs := map[string]bool{}
	for _, node := range result.GetNodes() {
		if node.GetType() != irv1.NodeType_NODE_TYPE_PACKAGE || node.GetName() != "demo" {
			continue
		}
		if namespaceIDs[node.GetId()] {
			t.Fatalf("duplicate namespace node id %q", node.GetId())
		}
		namespaceIDs[node.GetId()] = true
	}
	if len(namespaceIDs) != 2 {
		t.Fatalf("namespace nodes = %d, want 2", len(namespaceIDs))
	}
}

func TestCppAnalyzerClassMethodsUseDefines(t *testing.T) {
	root := t.TempDir()
	writeSourceFile(t, root, "src/service.cpp", "class Service { void run() {} };\n")

	result, err := NewCppAnalyzer().Analyze(context.Background(), root)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}

	classID := findNodeIDByTypeAndName(result.GetNodes(), irv1.NodeType_NODE_TYPE_CLASS, "Service")
	methodID := findNodeIDByTypeAndName(result.GetNodes(), irv1.NodeType_NODE_TYPE_METHOD, "run")
	if classID == "" || methodID == "" {
		t.Fatalf("classID=%q methodID=%q, want both present", classID, methodID)
	}
	if !hasEdge(result.GetEdges(), classID, methodID, irv1.EdgeType_EDGE_TYPE_DEFINES) {
		t.Fatalf("class -> method DEFINES edge not found")
	}
	if hasEdge(result.GetEdges(), classID, methodID, irv1.EdgeType_EDGE_TYPE_CONTAINS) {
		t.Fatalf("class -> method must not use CONTAINS")
	}
}

func TestPythonAnalyzerClassMethodsUseDefines(t *testing.T) {
	root := t.TempDir()
	writeSourceFile(t, root, "service.py", "class Service:\n    def run(self):\n        pass\n")

	result, err := NewPythonAnalyzer().Analyze(context.Background(), root)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}

	classID := findNodeIDByTypeAndName(result.GetNodes(), irv1.NodeType_NODE_TYPE_CLASS, "Service")
	methodID := findNodeIDByTypeAndName(result.GetNodes(), irv1.NodeType_NODE_TYPE_METHOD, "run")
	if classID == "" || methodID == "" {
		t.Fatalf("classID=%q methodID=%q, want both present", classID, methodID)
	}
	if !hasEdge(result.GetEdges(), classID, methodID, irv1.EdgeType_EDGE_TYPE_DEFINES) {
		t.Fatalf("class -> method DEFINES edge not found")
	}
	if hasEdge(result.GetEdges(), classID, methodID, irv1.EdgeType_EDGE_TYPE_CONTAINS) {
		t.Fatalf("class -> method must not use CONTAINS")
	}
}

func writeSourceFile(t *testing.T, root, relPath, source string) {
	t.Helper()
	path := filepath.Join(root, relPath)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatalf("mkdir source dir: %v", err)
	}
	if err := os.WriteFile(path, []byte(source), 0o644); err != nil {
		t.Fatalf("write source file: %v", err)
	}
}

func findFirstNodeIDByType(nodes []*irv1.Node, typ irv1.NodeType) string {
	for _, node := range nodes {
		if node.GetType() == typ {
			return node.GetId()
		}
	}
	return ""
}

func findNodeIDByTypeAndName(nodes []*irv1.Node, typ irv1.NodeType, name string) string {
	for _, node := range nodes {
		if node.GetType() == typ && node.GetName() == name {
			return node.GetId()
		}
	}
	return ""
}

func findEdgeFrom(edges []*irv1.Edge, sourceID string, typ irv1.EdgeType) *irv1.Edge {
	for _, edge := range edges {
		if edge.GetSourceId() == sourceID && edge.GetType() == typ {
			return edge
		}
	}
	return nil
}

func hasEdge(edges []*irv1.Edge, sourceID, targetID string, typ irv1.EdgeType) bool {
	for _, edge := range edges {
		if edge.GetSourceId() == sourceID && edge.GetTargetId() == targetID && edge.GetType() == typ {
			return true
		}
	}
	return false
}
