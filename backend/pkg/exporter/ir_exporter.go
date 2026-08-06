package exporter

import (
	"fmt"
	"io"

	"google.golang.org/protobuf/encoding/protojson"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// IRExporter is the interface for exporters that work with standard IR format
type IRExporter interface {
	FormatIR(result *irv1.AnalysisResult, w io.Writer) error
}

// IRJSONExporter exports IR as formatted JSON using protojson
type IRJSONExporter struct {
	Indent bool
}

// FormatIR writes the IR as JSON
func (e *IRJSONExporter) FormatIR(result *irv1.AnalysisResult, w io.Writer) error {
	opts := protojson.MarshalOptions{
		Multiline:       e.Indent,
		Indent:          "  ",
		EmitUnpopulated: false,
		UseProtoNames:   true,
	}

	data, err := opts.Marshal(result)
	if err != nil {
		return fmt.Errorf("failed to marshal IR to JSON: %w", err)
	}

	_, err = w.Write(data)
	return err
}

// IRSummaryExporter exports a human-readable summary of the IR
type IRSummaryExporter struct{}

// FormatIR writes a text summary of the IR
func (e *IRSummaryExporter) FormatIR(result *irv1.AnalysisResult, w io.Writer) error {
	fmt.Fprintf(w, "=== IR Analysis Summary ===\n\n")
	fmt.Fprintf(w, "Language:         %s\n", result.Language)
	fmt.Fprintf(w, "Analyzer Version: %s\n", result.AnalyzerVersion)
	if result.AnalyzedAt != nil {
		fmt.Fprintf(w, "Analyzed At:      %s\n", result.AnalyzedAt.AsTime().Format("2006-01-02 15:04:05"))
	}
	fmt.Fprintf(w, "\n")

	if result.Metrics != nil {
		fmt.Fprintf(w, "Metrics:\n")
		fmt.Fprintf(w, "  Total Nodes:  %d\n", result.Metrics.TotalNodes)
		fmt.Fprintf(w, "  Total Edges:  %d\n", result.Metrics.TotalEdges)
		fmt.Fprintf(w, "  Total Files:  %d\n", result.Metrics.TotalFiles)
		fmt.Fprintf(w, "\n")

		if len(result.Metrics.NodesByType) > 0 {
			fmt.Fprintf(w, "  Nodes by Type:\n")
			for nodeType, count := range result.Metrics.NodesByType {
				fmt.Fprintf(w, "    %s: %d\n", nodeType, count)
			}
			fmt.Fprintf(w, "\n")
		}

		if len(result.Metrics.EdgesByType) > 0 {
			fmt.Fprintf(w, "  Edges by Type:\n")
			for edgeType, count := range result.Metrics.EdgesByType {
				fmt.Fprintf(w, "    %s: %d\n", edgeType, count)
			}
		}
	}

	return nil
}
