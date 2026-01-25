package exporter

import (
	"fmt"
	"io"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// DOTExporter formats call graph as Graphviz DOT
type DOTExporter struct{}

// Format writes the call graph as DOT format to the writer
func (f *DOTExporter) Format(result *golang.AnalysisResult, w io.Writer) error {
	if result.CallGraph == nil {
		return fmt.Errorf("no call graph available")
	}

	fmt.Fprintf(w, "digraph callgraph {\n")
	fmt.Fprintf(w, "  rankdir=LR;\n")
	fmt.Fprintf(w, "  node [shape=box, style=rounded];\n\n")

	// Write nodes
	for _, node := range result.CallGraph.Nodes {
		label := node.Function
		if len(label) > 50 {
			label = label[:47] + "..."
		}
		fmt.Fprintf(w, "  n%d [label=\"%s\"];\n", node.ID, escapeLabel(label))
	}

	fmt.Fprintf(w, "\n")

	// Write edges
	for _, edge := range result.CallGraph.Edges {
		fmt.Fprintf(w, "  n%d -> n%d;\n", edge.From, edge.To)
	}

	fmt.Fprintf(w, "}\n")
	return nil
}

// escapeLabel escapes special characters in DOT labels
func escapeLabel(s string) string {
	// Simple escaping for common characters
	result := ""
	for _, ch := range s {
		switch ch {
		case '"':
			result += "\\\""
		case '\\':
			result += "\\\\"
		default:
			result += string(ch)
		}
	}
	return result
}
