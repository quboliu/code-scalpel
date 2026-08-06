package ir

import (
	"testing"

	goanalysis "github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"github.com/quboliu/code-scalpel/backend/tests/graphtest"
)

func TestGoConverter_ToIR(t *testing.T) {
	tests := []struct {
		name    string
		version string
		input   *goanalysis.AnalysisResult
	}{
		{
			name:    "main calls helper",
			version: "test-go-converter",
			input:   minimalGoAnalysisResult(),
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := NewGoConverter(tt.version).ToIR(tt.input)
			if err != nil {
				t.Fatalf("ToIR() error = %v", err)
			}

			if got.GetLanguage() != "go" {
				t.Fatalf("Language = %q, want go", got.GetLanguage())
			}
			if got.GetAnalyzerVersion() != tt.version {
				t.Fatalf("AnalyzerVersion = %q, want %q", got.GetAnalyzerVersion(), tt.version)
			}

			graphtest.AssertValidIR(t, got)
			graphtest.MustHaveNode(t, got, irv1.NodeType_NODE_TYPE_FUNCTION, "main")
			graphtest.MustHaveNode(t, got, irv1.NodeType_NODE_TYPE_FUNCTION, "helper")
			graphtest.MustHaveEdge(t, got, "main", irv1.EdgeType_EDGE_TYPE_CALLS, "helper")

			if count := graphtest.CountNodes(got, irv1.NodeType_NODE_TYPE_FUNCTION); count == 0 {
				t.Fatal("expected at least one FUNCTION node")
			}
			if count := graphtest.CountEdges(got, irv1.EdgeType_EDGE_TYPE_CALLS); count == 0 {
				t.Fatal("expected at least one CALLS edge")
			}
		})
	}
}

func minimalGoAnalysisResult() *goanalysis.AnalysisResult {
	const pkgPath = "example.com/fixture"

	// This is the smallest realistic subset that exercises Go function-node
	// conversion and call-edge resolution. Empty type/import/value slices are
	// valid here because ToIR only needs package metadata, functions, and the
	// call graph for this contract.
	return &goanalysis.AnalysisResult{
		Packages: []*goanalysis.PackageInfo{
			{
				PkgPath: pkgPath,
				Name:    "main",
				Files:   []string{"main.go"},
				Functions: []goanalysis.FunctionInfo{
					{
						Name:      "main",
						Signature: "func()",
						Position:  "main.go:3:1",
					},
					{
						Name:      "helper",
						Signature: "func()",
						Position:  "main.go:7:1",
					},
				},
			},
		},
		CallGraph: &goanalysis.CallGraphInfo{
			Nodes: []goanalysis.CallGraphNode{
				{
					ID:       1,
					Function: pkgPath + ".main",
					Package:  pkgPath,
					Name:     "main",
				},
				{
					ID:       2,
					Function: pkgPath + ".helper",
					Package:  pkgPath,
					Name:     "helper",
				},
			},
			Edges: []goanalysis.CallGraphEdge{
				{
					From:     1,
					To:       2,
					Position: "main.go:4:2",
				},
			},
		},
		Statistics: goanalysis.Statistics{
			NumPackages:  1,
			NumFunctions: 2,
			NumCallEdges: 1,
		},
	}
}
