package formatter

import (
	"fmt"
	"io"
	"net/url"
	"strings"

	"github.com/quboliu/code-scalpel/backend/analyzer"
)

// RDFFormatter formats call graph as RDF/Turtle
type RDFFormatter struct{}

// Format writes the call graph as RDF/Turtle format
func (f *RDFFormatter) Format(result *analyzer.AnalysisResult, w io.Writer) error {
	if result.CallGraph == nil {
		return fmt.Errorf("no call graph available")
	}

	// Write prefixes
	fmt.Fprintf(w, "@prefix call: <http://example.org/callgraph#> .\n")
	fmt.Fprintf(w, "@prefix fn: <http://example.org/function#> .\n")
	fmt.Fprintf(w, "@prefix pkg: <http://example.org/package#> .\n")
	fmt.Fprintf(w, "@prefix loc: <http://example.org/location#> .\n")
	fmt.Fprintf(w, "@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .\n")
	fmt.Fprintf(w, "@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .\n\n")

	// Create node lookup map
	nodeMap := make(map[int]*analyzer.CallGraphNode)
	for i := range result.CallGraph.Nodes {
		node := &result.CallGraph.Nodes[i]
		nodeMap[node.ID] = node
	}

	// Write function declarations
	functionSet := make(map[string]bool)
	for _, node := range result.CallGraph.Nodes {
		if !functionSet[node.Function] {
			functionSet[node.Function] = true
			funcURI := f.toURI(node.Function)
			pkgURI := f.toURI(node.Package)

			fmt.Fprintf(w, "fn:%s\n", funcURI)
			fmt.Fprintf(w, "    rdf:type call:Function ;\n")
			fmt.Fprintf(w, "    rdfs:label \"%s\" ;\n", escapeString(node.Function))
			if node.Package != "" {
				fmt.Fprintf(w, "    call:inPackage pkg:%s .\n\n", pkgURI)
			} else {
				fmt.Fprintf(w, "    .\n\n")
			}
		}
	}

	// Write call edges
	for _, edge := range result.CallGraph.Edges {
		caller := nodeMap[edge.From]
		callee := nodeMap[edge.To]

		if caller == nil || callee == nil {
			continue
		}

		callerURI := f.toURI(caller.Function)
		calleeURI := f.toURI(callee.Function)

		fmt.Fprintf(w, "fn:%s call:invokes fn:%s .\n", callerURI, calleeURI)

		// Add call site information if available
		if edge.Position != "" {
			fmt.Fprintf(w, "[\n")
			fmt.Fprintf(w, "    rdf:type call:CallSite ;\n")
			fmt.Fprintf(w, "    call:caller fn:%s ;\n", callerURI)
			fmt.Fprintf(w, "    call:callee fn:%s ;\n", calleeURI)
			fmt.Fprintf(w, "    call:location \"%s\"\n", escapeString(edge.Position))
			fmt.Fprintf(w, "] .\n\n")
		}
	}

	return nil
}

// toURI converts a function/package name to a valid URI segment
func (f *RDFFormatter) toURI(name string) string {
	// Remove special characters and encode
	safe := strings.ReplaceAll(name, "(", "_")
	safe = strings.ReplaceAll(safe, ")", "_")
	safe = strings.ReplaceAll(safe, "*", "ptr_")
	safe = strings.ReplaceAll(safe, "/", "_")
	safe = strings.ReplaceAll(safe, ".", "_")
	safe = strings.ReplaceAll(safe, " ", "_")
	safe = strings.ReplaceAll(safe, "[", "_")
	safe = strings.ReplaceAll(safe, "]", "_")
	safe = url.PathEscape(safe)
	return safe
}

// escapeString escapes special characters for RDF literals
func escapeString(s string) string {
	s = strings.ReplaceAll(s, "\\", "\\\\")
	s = strings.ReplaceAll(s, "\"", "\\\"")
	s = strings.ReplaceAll(s, "\n", "\\n")
	s = strings.ReplaceAll(s, "\r", "\\r")
	return s
}
