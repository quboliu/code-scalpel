package exporter

import (
	"fmt"
	"io"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// TemplateExporter formats call graph using a simple text template
type TemplateExporter struct {
	MaxFunctions        int // Maximum number of functions to display (-1 for all)
	MaxCallsPerFunction int // Maximum calls per function to display (-1 for all)
}

// Format writes the call graph in a human-readable template format
func (f *TemplateExporter) Format(result *golang.AnalysisResult, w io.Writer) error {
	if result.CallGraph == nil {
		return fmt.Errorf("no call graph available")
	}

	// Set defaults if not configured
	maxFuncs := f.MaxFunctions
	if maxFuncs == 0 {
		maxFuncs = 20 // Default: show 20 functions
	}

	maxCalls := f.MaxCallsPerFunction
	if maxCalls == 0 {
		maxCalls = 10 // Default: show 10 calls per function
	}

	// Write header
	fmt.Fprintf(w, "=== Call Graph Report ===\n\n")
	fmt.Fprintf(w, "Summary:\n")
	fmt.Fprintf(w, "  Total Functions: %d\n", len(result.CallGraph.Nodes))
	fmt.Fprintf(w, "  Total Calls:     %d\n\n", len(result.CallGraph.Edges))

	// Create node lookup map
	nodeMap := make(map[int]*golang.CallGraphNode)
	for i := range result.CallGraph.Nodes {
		node := &result.CallGraph.Nodes[i]
		nodeMap[node.ID] = node
	}

	// Group edges by caller
	callsByFunc := make(map[string][]string)
	for _, edge := range result.CallGraph.Edges {
		caller := nodeMap[edge.From]
		callee := nodeMap[edge.To]

		if caller == nil || callee == nil {
			continue
		}

		var callInfo string
		if edge.Position != "" {
			callInfo = fmt.Sprintf("%s [at %s]", callee.Function, edge.Position)
		} else {
			callInfo = callee.Function
		}

		callsByFunc[caller.Function] = append(callsByFunc[caller.Function], callInfo)
	}

	// Write call relationships
	fmt.Fprintf(w, "Call Relationships:\n")
	fmt.Fprintf(w, "---\n\n")

	count := 0
	for caller, callees := range callsByFunc {
		// Check if we should stop (if maxFuncs is not -1 meaning unlimited)
		if maxFuncs != -1 && count >= maxFuncs {
			remaining := len(callsByFunc) - count
			fmt.Fprintf(w, "\n... and %d more functions (use -template-max-funcs=-1 to show all)\n", remaining)
			break
		}

		fmt.Fprintf(w, "%s calls:\n", caller)
		for i, callee := range callees {
			// Check if we should stop showing calls for this function
			if maxCalls != -1 && i >= maxCalls {
				fmt.Fprintf(w, "  ... and %d more (use -template-max-calls=-1 to show all)\n", len(callees)-i)
				break
			}
			fmt.Fprintf(w, "  -> %s\n", callee)
		}
		fmt.Fprintf(w, "\n")
		count++
	}

	return nil
}
