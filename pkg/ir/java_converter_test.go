package ir

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/common"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"github.com/quboliu/code-scalpel/backend/tests/graphtest"
)

func TestJavaConverter_ToIR(t *testing.T) {
	tests := []struct {
		name    string
		version string
		input   *common.AnalysisResult
	}{
		{
			name:    "class defines main and helper",
			version: "test-java-converter",
			input:   minimalJavaAnalysisResult(),
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := NewJavaConverter(tt.version).ToIR(tt.input)
			if err != nil {
				t.Fatalf("ToIR() error = %v", err)
			}

			if got.GetLanguage() != "java" {
				t.Fatalf("Language = %q, want java", got.GetLanguage())
			}
			if got.GetAnalyzerVersion() != tt.version {
				t.Fatalf("AnalyzerVersion = %q, want %q", got.GetAnalyzerVersion(), tt.version)
			}

			graphtest.AssertValidIR(t, got)
			graphtest.MustHaveNode(t, got, irv1.NodeType_NODE_TYPE_PACKAGE, "com.example")
			graphtest.MustHaveNode(t, got, irv1.NodeType_NODE_TYPE_CLASS, "Main")
			graphtest.MustHaveNode(t, got, irv1.NodeType_NODE_TYPE_METHOD, "Main.main")
			graphtest.MustHaveNode(t, got, irv1.NodeType_NODE_TYPE_METHOD, "Main.helper")
			graphtest.MustHaveEdge(t, got, "com.example", irv1.EdgeType_EDGE_TYPE_CONTAINS, "Main")
			graphtest.MustHaveEdge(t, got, "Main", irv1.EdgeType_EDGE_TYPE_DEFINES, "Main.main")
			graphtest.MustHaveEdge(t, got, "Main", irv1.EdgeType_EDGE_TYPE_DEFINES, "Main.helper")

			// CALLS 边现在连到真实声明的方法节点（main → helper），不再是 cgnode:<id> 悬空边。
			// AssertValidIR 上面已确认无 no_dangling_edge 违规。
			graphtest.MustHaveEdge(t, got, "Main.main", irv1.EdgeType_EDGE_TYPE_CALLS, "Main.helper")
			if count := graphtest.CountEdges(got, irv1.EdgeType_EDGE_TYPE_CALLS); count == 0 {
				t.Fatal("expected at least one CALLS edge from the call graph")
			}

			if count := graphtest.CountNodes(got, irv1.NodeType_NODE_TYPE_CLASS); count == 0 {
				t.Fatal("expected at least one CLASS node")
			}
			if count := graphtest.CountNodes(got, irv1.NodeType_NODE_TYPE_METHOD); count == 0 {
				t.Fatal("expected at least one METHOD node")
			}
			if count := graphtest.CountEdges(got, irv1.EdgeType_EDGE_TYPE_CONTAINS); count == 0 {
				t.Fatal("expected at least one CONTAINS edge")
			}
			if count := graphtest.CountEdges(got, irv1.EdgeType_EDGE_TYPE_DEFINES); count == 0 {
				t.Fatal("expected at least one DEFINES edge")
			}
		})
	}
}

func minimalJavaAnalysisResult() *common.AnalysisResult {
	const pkgPath = "com.example"

	// This is the smallest realistic subset that exercises Java package,
	// class, and method conversion — now including a CallGraph (main → helper).
	// JavaConverter maps cgnode IDs back to the declared method nodes via
	// method:<Package>.<Function>, so CALLS edges connect real nodes and the
	// result passes AssertValidIR (no dangling cgnode:<id> edges).
	return &common.AnalysisResult{
		Language: "java",
		Packages: []*common.PackageInfo{
			{
				PkgPath: pkgPath,
				Name:    "example",
				Files:   []string{"src/main/java/com/example/Main.java"},
				Structs: []common.TypeInfo{
					{
						Name:     "Main",
						PkgPath:  pkgPath,
						Position: "src/main/java/com/example/Main.java:3:1",
						Methods: []common.FunctionInfo{
							{
								Name:      "main",
								Signature: "public static void main(String[] args)",
								Position:  "src/main/java/com/example/Main.java:4:2",
								Receiver:  "Main",
							},
							{
								Name:      "helper",
								Signature: "private static void helper()",
								Position:  "src/main/java/com/example/Main.java:8:2",
								Receiver:  "Main",
							},
						},
					},
				},
			},
		},
		CallGraph: &common.CallGraphInfo{
			Nodes: []common.CallGraphNode{
				{ID: 0, Function: "Main.main", Package: pkgPath},
				{ID: 1, Function: "Main.helper", Package: pkgPath},
			},
			Edges: []common.CallGraphEdge{
				{From: 0, To: 1, Position: "src/main/java/com/example/Main.java:5:3"},
			},
		},
		Statistics: common.Statistics{
			NumPackages:  1,
			NumStructs:   1,
			NumFunctions: 2,
		},
	}
}
