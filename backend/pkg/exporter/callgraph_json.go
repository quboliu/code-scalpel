package exporter

import (
	"encoding/json"
	"fmt"
	"io"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// CallGraphJSON represents a call graph in JSON format
type CallGraphJSON struct {
	Nodes []CGNode `json:"nodes"`
	Edges []CGEdge `json:"edges"`
	Stats CGStats  `json:"stats"`
}

// CGNode represents a node in the call graph JSON
type CGNode struct {
	ID       int    `json:"id"`
	Function string `json:"function"`
	Package  string `json:"package"`
}

// CGEdge represents an edge in the call graph JSON
type CGEdge struct {
	From     int    `json:"from"`
	To       int    `json:"to"`
	CallSite string `json:"callSite,omitempty"`
}

// CGStats contains statistics about the call graph
type CGStats struct {
	NodeCount int `json:"nodeCount"`
	EdgeCount int `json:"edgeCount"`
}

// CallGraphJSONExporter formats call graph as JSON
type CallGraphJSONExporter struct {
	Indent bool
}

// Format writes the call graph as JSON
func (f *CallGraphJSONExporter) Format(result *golang.AnalysisResult, w io.Writer) error {
	if result.CallGraph == nil {
		return fmt.Errorf("no call graph available")
	}

	cg := CallGraphJSON{
		Nodes: make([]CGNode, 0, len(result.CallGraph.Nodes)),
		Edges: make([]CGEdge, 0, len(result.CallGraph.Edges)),
		Stats: CGStats{
			NodeCount: len(result.CallGraph.Nodes),
			EdgeCount: len(result.CallGraph.Edges),
		},
	}

	// Convert nodes
	for _, node := range result.CallGraph.Nodes {
		cg.Nodes = append(cg.Nodes, CGNode{
			ID:       node.ID,
			Function: node.Function,
			Package:  node.Package,
		})
	}

	// Convert edges
	for _, edge := range result.CallGraph.Edges {
		cg.Edges = append(cg.Edges, CGEdge{
			From:     edge.From,
			To:       edge.To,
			CallSite: edge.Position,
		})
	}

	encoder := json.NewEncoder(w)
	if f.Indent {
		encoder.SetIndent("", "  ")
	}
	return encoder.Encode(cg)
}
