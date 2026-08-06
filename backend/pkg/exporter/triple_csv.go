package exporter

import (
	"encoding/csv"
	"fmt"
	"io"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// TripleCSVExporter formats call graph as standard RDF-style triples (Subject, Predicate, Object)
type TripleCSVExporter struct{}

// Format writes the call graph as triple CSV
func (f *TripleCSVExporter) Format(result *golang.AnalysisResult, w io.Writer) error {
	if result.CallGraph == nil {
		return fmt.Errorf("no call graph available")
	}

	writer := csv.NewWriter(w)
	defer writer.Flush()

	// Write header
	if err := writer.Write([]string{"Subject", "Predicate", "Object"}); err != nil {
		return err
	}

	// Create node lookup map
	nodeMap := make(map[int]*golang.CallGraphNode)
	for i := range result.CallGraph.Nodes {
		node := &result.CallGraph.Nodes[i]
		nodeMap[node.ID] = node
	}

	// Write edges as triples
	for _, edge := range result.CallGraph.Edges {
		caller := nodeMap[edge.From]
		callee := nodeMap[edge.To]

		if caller == nil || callee == nil {
			continue
		}

		record := []string{
			caller.Function, // Subject
			"calls",         // Predicate
			callee.Function, // Object
		}

		if err := writer.Write(record); err != nil {
			return err
		}
	}

	return nil
}
