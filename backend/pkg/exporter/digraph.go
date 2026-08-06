package exporter

import (
	"fmt"
	"io"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// DigraphExporter formats call graph for golang.org/x/tools/cmd/digraph
type DigraphExporter struct{}

// Format writes the call graph in digraph format
func (f *DigraphExporter) Format(result *golang.AnalysisResult, w io.Writer) error {
	if result.CallGraph == nil {
		return fmt.Errorf("no call graph available")
	}

	// Create node lookup map
	nodeMap := make(map[int]*golang.CallGraphNode)
	for i := range result.CallGraph.Nodes {
		node := &result.CallGraph.Nodes[i]
		nodeMap[node.ID] = node
	}

	// Write edges in digraph format: "caller callee"
	for _, edge := range result.CallGraph.Edges {
		caller := nodeMap[edge.From]
		callee := nodeMap[edge.To]

		if caller == nil || callee == nil {
			continue
		}

		fmt.Fprintf(w, "%s %s\n", caller.Function, callee.Function)
	}

	return nil
}
