package exporter

import (
	"fmt"
	"io"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// TextExporter formats analysis results as human-readable text
type TextExporter struct{}

// Format writes the analysis result as text to the writer
func (f *TextExporter) Format(result *golang.AnalysisResult, w io.Writer) error {
	// Print statistics
	fmt.Fprintf(w, "=== Code Analysis Summary ===\n\n")
	fmt.Fprintf(w, "Statistics:\n")
	fmt.Fprintf(w, "  Packages:   %d\n", result.Statistics.NumPackages)
	fmt.Fprintf(w, "  Structs:    %d\n", result.Statistics.NumStructs)
	fmt.Fprintf(w, "  Interfaces: %d\n", result.Statistics.NumInterfaces)
	fmt.Fprintf(w, "  Functions:  %d\n", result.Statistics.NumFunctions)
	fmt.Fprintf(w, "  Call Edges: %d\n\n", result.Statistics.NumCallEdges)

	// Print package details
	fmt.Fprintf(w, "Packages:\n")
	for _, pkg := range result.Packages {
		fmt.Fprintf(w, "  [%s] %s\n", pkg.Name, pkg.PkgPath)
		fmt.Fprintf(w, "    Files:      %d\n", len(pkg.Files))
		fmt.Fprintf(w, "    Structs:    %d\n", len(pkg.Structs))
		fmt.Fprintf(w, "    Interfaces: %d\n", len(pkg.Interfaces))
		fmt.Fprintf(w, "    Functions:  %d\n", len(pkg.Functions))
		fmt.Fprintf(w, "\n")
	}

	// Print top-level structs
	if result.Statistics.NumStructs > 0 {
		fmt.Fprintf(w, "Top Structs:\n")
		count := 0
		for _, pkg := range result.Packages {
			for _, s := range pkg.Structs {
				if count >= 10 {
					break
				}
				fmt.Fprintf(w, "  %s.%s (methods: %d)\n", pkg.Name, s.Name, len(s.Methods))
				count++
			}
			if count >= 10 {
				break
			}
		}
		fmt.Fprintf(w, "\n")
	}

	// Print top-level interfaces
	if result.Statistics.NumInterfaces > 0 {
		fmt.Fprintf(w, "Top Interfaces:\n")
		count := 0
		for _, pkg := range result.Packages {
			for _, iface := range pkg.Interfaces {
				if count >= 10 {
					break
				}
				fmt.Fprintf(w, "  %s.%s (methods: %d)\n", pkg.Name, iface.Name, len(iface.Methods))
				count++
			}
			if count >= 10 {
				break
			}
		}
		fmt.Fprintf(w, "\n")
	}

	return nil
}
