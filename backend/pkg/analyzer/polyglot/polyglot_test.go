package polyglot

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestAnalyzeMergesGoAndPythonSlices(t *testing.T) {
	root := t.TempDir()
	writePolyglotFile(t, root, "cmd/app/main.go", "package main\nfunc main() {}\n")
	writePolyglotFile(t, root, "tools/app.py", "def main():\n    pass\n")

	registry := analyzer.NewRegistry()
	registry.Register(fakeAnalyzer{
		key:             analyzer.LanguageGo,
		sourceLanguage:  analyzer.LanguageGo,
		analyzerVersion: "fake-go-v1",
		nodes: []*irv1.Node{
			testNode("shared", irv1.NodeType_NODE_TYPE_FUNCTION, "main"),
			testNode("helper", irv1.NodeType_NODE_TYPE_FUNCTION, "helper"),
		},
		edges: []*irv1.Edge{
			testEdge("shared", "helper", irv1.EdgeType_EDGE_TYPE_CALLS),
		},
	})
	registry.Register(fakeAnalyzer{
		key:             analyzer.LanguagePython,
		sourceLanguage:  analyzer.LanguagePython,
		analyzerVersion: "fake-python-v1",
		nodes: []*irv1.Node{
			testNode("shared", irv1.NodeType_NODE_TYPE_FUNCTION, "main"),
		},
	})

	result, err := New(Config{Registry: registry, Fallbacks: map[string]analyzer.Analyzer{}}).Analyze(context.Background(), root)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if result.GetLanguage() != Language {
		t.Fatalf("Language = %q, want %q", result.GetLanguage(), Language)
	}
	if result.GetAnalyzerVersion() != AnalyzerVersion {
		t.Fatalf("AnalyzerVersion = %q, want %q", result.GetAnalyzerVersion(), AnalyzerVersion)
	}
	if result.GetMetrics().GetTotalFiles() != 2 {
		t.Fatalf("TotalFiles = %d, want 2", result.GetMetrics().GetTotalFiles())
	}
	if result.GetMetrics().GetTotalNodes() != int64(len(result.GetNodes())) {
		t.Fatalf("TotalNodes = %d, want len(nodes) %d", result.GetMetrics().GetTotalNodes(), len(result.GetNodes()))
	}
	if result.GetMetrics().GetTotalEdges() != int64(len(result.GetEdges())) {
		t.Fatalf("TotalEdges = %d, want len(edges) %d", result.GetMetrics().GetTotalEdges(), len(result.GetEdges()))
	}
	if result.GetMetrics().GetNodesByType()["FUNCTION"] != 3 {
		t.Fatalf("NodesByType[FUNCTION] = %d, want 3", result.GetMetrics().GetNodesByType()["FUNCTION"])
	}
	if result.GetMetrics().GetEdgesByType()["CALLS"] != 1 {
		t.Fatalf("EdgesByType[CALLS] = %d, want 1", result.GetMetrics().GetEdgesByType()["CALLS"])
	}

	assertUniqueNodeIDs(t, result.GetNodes())
	goNode := findNodeByID(t, result.GetNodes(), "go:shared")
	pythonNode := findNodeByID(t, result.GetNodes(), "python:shared")
	assertNodeScope(t, goNode, analyzer.LanguageGo, "go", "fake-go-v1")
	assertNodeScope(t, pythonNode, analyzer.LanguagePython, "python", "fake-python-v1")

	edge := findEdge(result.GetEdges(), "go:shared", "go:helper", irv1.EdgeType_EDGE_TYPE_CALLS)
	if edge == nil {
		t.Fatalf("merged CALLS edge not found: %+v", result.GetEdges())
	}
	if edge.GetProperties()["language"] != analyzer.LanguageGo {
		t.Fatalf("edge language = %q, want go", edge.GetProperties()["language"])
	}
	if edge.GetProperties()["analysis_scope"] != "go" {
		t.Fatalf("edge analysis_scope = %q, want go", edge.GetProperties()["analysis_scope"])
	}
	if edge.GetProperties()["provenance"] != "fake-static" {
		t.Fatalf("edge provenance = %q, want preserved fake-static", edge.GetProperties()["provenance"])
	}
}

func TestAnalyzeUsesTreeSitterFallbackWhenStrongEngineDisabled(t *testing.T) {
	root := t.TempDir()
	writePolyglotFile(t, root, "src/main/java/demo/Service.java", "package demo;\nclass Service {}\n")

	registry := analyzer.NewRegistry()
	registry.Register(fakeAnalyzer{
		key:             analyzer.LanguageJava,
		sourceLanguage:  analyzer.LanguageJava,
		analyzerVersion: "treesitter-java",
		nodes: []*irv1.Node{
			testNode("fallback", irv1.NodeType_NODE_TYPE_CLASS, "Fallback"),
		},
	})
	registry.Register(fakeAnalyzer{
		key:             "java-jdt",
		sourceLanguage:  analyzer.LanguageJava,
		analyzerVersion: "java-jdt-test",
		nodes: []*irv1.Node{
			testNode("strong", irv1.NodeType_NODE_TYPE_CLASS, "Strong"),
		},
	})

	result, err := New(Config{Registry: registry, Fallbacks: map[string]analyzer.Analyzer{}}).Analyze(context.Background(), root)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if findNode(result.GetNodes(), "java:fallback") == nil {
		t.Fatalf("fallback java node not found: %+v", result.GetNodes())
	}
	if findNode(result.GetNodes(), "java:strong") != nil {
		t.Fatalf("strong java analyzer ran while JavaEngine flag was disabled")
	}
}

func TestAnalyzePrefersStrongJavaAnalyzerWhenEnabled(t *testing.T) {
	root := t.TempDir()
	writePolyglotFile(t, root, "src/main/java/demo/Service.java", "package demo;\nclass Service {}\n")

	registry := analyzer.NewRegistry()
	registry.Register(fakeAnalyzer{
		key:             analyzer.LanguageJava,
		sourceLanguage:  analyzer.LanguageJava,
		analyzerVersion: "treesitter-java",
		nodes: []*irv1.Node{
			testNode("fallback", irv1.NodeType_NODE_TYPE_CLASS, "Fallback"),
		},
	})
	registry.Register(fakeAnalyzer{
		key:             "java-jdt",
		sourceLanguage:  analyzer.LanguageJava,
		analyzerVersion: "java-jdt-test",
		nodes: []*irv1.Node{
			testNode("strong", irv1.NodeType_NODE_TYPE_CLASS, "Strong"),
		},
	})

	result, err := New(Config{
		Registry:  registry,
		Flags:     analyzer.EngineFlags{JavaEngine: true},
		Fallbacks: map[string]analyzer.Analyzer{},
	}).Analyze(context.Background(), root)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if findNode(result.GetNodes(), "java:strong") == nil {
		t.Fatalf("strong java node not found: %+v", result.GetNodes())
	}
	if findNode(result.GetNodes(), "java:fallback") != nil {
		t.Fatalf("fallback java analyzer ran despite java-jdt availability")
	}
	node := findNodeByID(t, result.GetNodes(), "java:strong")
	if got := node.GetProperties()["analyzer"]; got != "java-jdt-test" {
		t.Fatalf("node analyzer = %q, want java-jdt-test", got)
	}
}

func TestAnalyzeFallsBackWhenSelectedAnalyzerFails(t *testing.T) {
	root := t.TempDir()
	writePolyglotFile(t, root, "cmd/app/main.go", "package main\nfunc main() {}\n")

	registry := analyzer.NewRegistry()
	registry.Register(fakeAnalyzer{
		key: analyzer.LanguageGo,
		err: errors.New("go list failed"),
	})

	result, err := New(Config{
		Registry: registry,
		Fallbacks: map[string]analyzer.Analyzer{
			analyzer.LanguageGo: fakeAnalyzer{
				key:             analyzer.LanguageGo,
				sourceLanguage:  analyzer.LanguageGo,
				analyzerVersion: "treesitter-go-test",
				nodes: []*irv1.Node{
					testNode("fallback", irv1.NodeType_NODE_TYPE_FUNCTION, "main"),
				},
			},
		},
	}).Analyze(context.Background(), root)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}

	node := findNodeByID(t, result.GetNodes(), "go:fallback")
	props := node.GetProperties()
	if props["analyzer"] != "treesitter-go-test" {
		t.Fatalf("node analyzer = %q, want fallback analyzer", props["analyzer"])
	}
	if props["fallback"] != "true" {
		t.Fatalf("fallback property = %q, want true", props["fallback"])
	}
	if props["fallback_from"] != analyzer.LanguageGo {
		t.Fatalf("fallback_from = %q, want %q", props["fallback_from"], analyzer.LanguageGo)
	}
	if !strings.Contains(props["fallback_reason"], "go list failed") {
		t.Fatalf("fallback_reason = %q, want original error", props["fallback_reason"])
	}
}

func TestAnalyzeDoesNotFallbackOnContextCancellation(t *testing.T) {
	root := t.TempDir()
	writePolyglotFile(t, root, "cmd/app/main.go", "package main\nfunc main() {}\n")

	registry := analyzer.NewRegistry()
	registry.Register(fakeAnalyzer{
		key: analyzer.LanguageGo,
		err: context.Canceled,
	})

	_, err := New(Config{
		Registry: registry,
		Fallbacks: map[string]analyzer.Analyzer{
			analyzer.LanguageGo: fakeAnalyzer{
				key:             analyzer.LanguageGo,
				sourceLanguage:  analyzer.LanguageGo,
				analyzerVersion: "treesitter-go-test",
				nodes: []*irv1.Node{
					testNode("fallback", irv1.NodeType_NODE_TYPE_FUNCTION, "main"),
				},
			},
		},
	}).Analyze(context.Background(), root)
	if err == nil {
		t.Fatalf("Analyze() error = nil, want context cancellation")
	}
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("Analyze() error = %v, want context.Canceled", err)
	}
}

type fakeAnalyzer struct {
	key             string
	sourceLanguage  string
	analyzerVersion string
	nodes           []*irv1.Node
	edges           []*irv1.Edge
	err             error
}

func (a fakeAnalyzer) Language() string {
	return a.key
}

func (a fakeAnalyzer) SupportedExtensions() []string {
	return nil
}

func (a fakeAnalyzer) Analyze(context.Context, string) (*irv1.AnalysisResult, error) {
	if a.err != nil {
		return nil, a.err
	}
	return &irv1.AnalysisResult{
		Language:        a.sourceLanguage,
		AnalyzerVersion: a.analyzerVersion,
		Nodes:           a.nodes,
		Edges:           a.edges,
		Metrics: &irv1.AnalysisMetrics{
			TotalNodes: int64(len(a.nodes)),
			TotalEdges: int64(len(a.edges)),
		},
	}, nil
}

func testNode(id string, typ irv1.NodeType, name string) *irv1.Node {
	return &irv1.Node{
		Id:            id,
		Type:          typ,
		Name:          name,
		QualifiedName: name,
		Properties: map[string]string{
			"provenance": "fake-node",
		},
	}
}

func testEdge(source, target string, typ irv1.EdgeType) *irv1.Edge {
	return &irv1.Edge{
		SourceId: source,
		TargetId: target,
		Type:     typ,
		Properties: map[string]string{
			"provenance": "fake-static",
		},
	}
}

func writePolyglotFile(t *testing.T, root, relPath, content string) {
	t.Helper()
	path := filepath.Join(root, relPath)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatalf("mkdir %s: %v", filepath.Dir(path), err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatalf("write %s: %v", relPath, err)
	}
}

func assertUniqueNodeIDs(t *testing.T, nodes []*irv1.Node) {
	t.Helper()
	seen := make(map[string]bool, len(nodes))
	for _, node := range nodes {
		if seen[node.GetId()] {
			t.Fatalf("duplicate node id after merge: %s", node.GetId())
		}
		seen[node.GetId()] = true
	}
}

func assertNodeScope(t *testing.T, node *irv1.Node, language, scope, analyzerVersion string) {
	t.Helper()
	props := node.GetProperties()
	if props["language"] != language {
		t.Fatalf("node %s language = %q, want %q", node.GetId(), props["language"], language)
	}
	if props["source_language"] != language {
		t.Fatalf("node %s source_language = %q, want %q", node.GetId(), props["source_language"], language)
	}
	if props["analysis_scope"] != scope {
		t.Fatalf("node %s analysis_scope = %q, want %q", node.GetId(), props["analysis_scope"], scope)
	}
	if props["analyzer"] != analyzerVersion {
		t.Fatalf("node %s analyzer = %q, want %q", node.GetId(), props["analyzer"], analyzerVersion)
	}
}

func findNodeByID(t *testing.T, nodes []*irv1.Node, id string) *irv1.Node {
	t.Helper()
	node := findNode(nodes, id)
	if node == nil {
		t.Fatalf("node %s not found: %+v", id, nodes)
	}
	return node
}

func findNode(nodes []*irv1.Node, id string) *irv1.Node {
	for _, node := range nodes {
		if node.GetId() == id {
			return node
		}
	}
	return nil
}

func findEdge(edges []*irv1.Edge, source, target string, typ irv1.EdgeType) *irv1.Edge {
	for _, edge := range edges {
		if edge.GetSourceId() == source && edge.GetTargetId() == target && edge.GetType() == typ {
			return edge
		}
	}
	return nil
}
