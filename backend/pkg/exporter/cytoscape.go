package exporter

import (
	"encoding/json"
	"fmt"
	"io"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// CytoscapeJSON represents Cytoscape.js compatible JSON format
type CytoscapeJSON struct {
	Elements CytoscapeElements `json:"elements"`
}

// CytoscapeElements contains nodes and edges
type CytoscapeElements struct {
	Nodes []CytoscapeNode `json:"nodes"`
	Edges []CytoscapeEdge `json:"edges"`
}

// CytoscapeNode represents a node in Cytoscape format
type CytoscapeNode struct {
	Data CytoscapeNodeData `json:"data"`
}

// CytoscapeNodeData contains node properties
type CytoscapeNodeData struct {
	ID      string `json:"id"`
	Label   string `json:"label"`
	Package string `json:"package,omitempty"`
}

// CytoscapeEdge represents an edge in Cytoscape format
type CytoscapeEdge struct {
	Data CytoscapeEdgeData `json:"data"`
}

// CytoscapeEdgeData contains edge properties
type CytoscapeEdgeData struct {
	ID       string `json:"id"`
	Source   string `json:"source"`
	Target   string `json:"target"`
	CallSite string `json:"callSite,omitempty"`
}

// CytoscapeExporter formats call graph for Cytoscape.js
type CytoscapeExporter struct {
	Indent bool
}

// Format writes the call graph in Cytoscape.js JSON format
func (f *CytoscapeExporter) Format(result *golang.AnalysisResult, w io.Writer) error {
	if result.CallGraph == nil {
		return fmt.Errorf("no call graph available")
	}

	cyto := CytoscapeJSON{
		Elements: CytoscapeElements{
			Nodes: make([]CytoscapeNode, 0, len(result.CallGraph.Nodes)),
			Edges: make([]CytoscapeEdge, 0, len(result.CallGraph.Edges)),
		},
	}

	// Add nodes
	for _, node := range result.CallGraph.Nodes {
		cyto.Elements.Nodes = append(cyto.Elements.Nodes, CytoscapeNode{
			Data: CytoscapeNodeData{
				ID:      fmt.Sprintf("n%d", node.ID),
				Label:   node.Function,
				Package: node.Package,
			},
		})
	}

	// Add edges
	for i, edge := range result.CallGraph.Edges {
		cyto.Elements.Edges = append(cyto.Elements.Edges, CytoscapeEdge{
			Data: CytoscapeEdgeData{
				ID:       fmt.Sprintf("e%d", i),
				Source:   fmt.Sprintf("n%d", edge.From),
				Target:   fmt.Sprintf("n%d", edge.To),
				CallSite: edge.Position,
			},
		})
	}

	encoder := json.NewEncoder(w)
	if f.Indent {
		encoder.SetIndent("", "  ")
	}
	return encoder.Encode(cyto)
}
