// Code Scalpel CLI - A static analysis tool for Go and Java source code
package main

import (
	"flag"
	"fmt"
	"os"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/common"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/java"
	"github.com/quboliu/code-scalpel/backend/pkg/exporter"
	"github.com/quboliu/code-scalpel/backend/pkg/ir"
)

var version = "dev"

func main() {
	// Command line flags
	lang := flag.String("lang", "go", "Language to analyze: go, java")
	dir := flag.String("dir", ".", "Target directory to analyze")
	pattern := flag.String("pattern", "./...", "Package pattern to load (Go only)")
	format := flag.String("format", "text", `Output format:
    text            - Human-readable summary
    json            - Complete analysis result in JSON
    csv             - Call graph as CSV
    cytoscape       - Cytoscape.js compatible JSON
    dot             - Call graph as Graphviz DOT
    ir              - Standard IR summary (language-agnostic)
    ir-json         - Standard IR as JSON (for downstream processing)`)
	output := flag.String("output", "", "Output file (default: stdout)")
	algorithm := flag.String("algorithm", "cha", "Call graph algorithm (Go only): cha, rta, static")
	indent := flag.Bool("indent", true, "Indent JSON output")
	showVersion := flag.Bool("version", false, "Show version information")

	flag.Parse()

	if *showVersion {
		fmt.Printf("code-scalpel version %s\n", version)
		os.Exit(0)
	}

	// Run analysis based on language
	switch *lang {
	case "go":
		if err := runGoAnalysis(*dir, *pattern, *algorithm, *format, *output, *indent); err != nil {
			fmt.Fprintf(os.Stderr, "Analysis failed: %v\n", err)
			os.Exit(1)
		}
	case "java":
		if err := runJavaAnalysis(*dir, *format, *output, *indent); err != nil {
			fmt.Fprintf(os.Stderr, "Analysis failed: %v\n", err)
			os.Exit(1)
		}
	default:
		fmt.Fprintf(os.Stderr, "Unsupported language: %s\n", *lang)
		os.Exit(1)
	}
}

// runGoAnalysis performs Go source code analysis
func runGoAnalysis(dir, pattern, algorithm, format, output string, indent bool) error {
	fmt.Fprintf(os.Stderr, "Loading Go packages from %s with pattern %s...\n", dir, pattern)

	// Load packages
	pkgs, err := golang.LoadPackages(golang.LoadConfig{
		Dir:     dir,
		Pattern: pattern,
		Tests:   false,
	})
	if err != nil {
		return fmt.Errorf("failed to load packages: %w", err)
	}
	fmt.Fprintf(os.Stderr, "Loaded %d package(s)\n", len(pkgs))

	// Build SSA
	fmt.Fprintf(os.Stderr, "Building SSA...\n")
	prog, err := golang.BuildSSA(pkgs, golang.DefaultSSAConfig())
	if err != nil {
		return fmt.Errorf("failed to build SSA: %w", err)
	}
	fmt.Fprintf(os.Stderr, "SSA built successfully\n")

	// Build call graph
	fmt.Fprintf(os.Stderr, "Building call graph using %s algorithm...\n", algorithm)
	var algo golang.CallGraphAlgorithm
	switch algorithm {
	case "cha":
		algo = golang.AlgorithmCHA
	case "rta":
		algo = golang.AlgorithmRTA
	case "static":
		algo = golang.AlgorithmStatic
	default:
		return fmt.Errorf("unknown algorithm: %s", algorithm)
	}

	cg, err := golang.BuildCallGraph(prog, algo)
	if err != nil {
		return fmt.Errorf("failed to build call graph: %w", err)
	}
	fmt.Fprintf(os.Stderr, "Call graph built with %d nodes\n", len(cg.Nodes))

	// Collect analysis data
	fmt.Fprintf(os.Stderr, "Collecting analysis data...\n")
	collector := golang.NewCollector(pkgs, prog, cg)
	result := collector.Collect()
	fmt.Fprintf(os.Stderr, "Analysis complete!\n\n")

	// Format output
	return formatGoOutput(result, format, output, indent)
}

// formatGoOutput formats and writes the Go analysis result
func formatGoOutput(result *golang.AnalysisResult, format, output string, indent bool) error {
	// Determine output writer
	var w *os.File
	if output == "" {
		w = os.Stdout
	} else {
		var err error
		w, err = os.Create(output)
		if err != nil {
			return fmt.Errorf("failed to create output file: %w", err)
		}
		defer w.Close()
	}

	// Handle IR formats separately
	if format == "ir" || format == "ir-json" {
		converter := ir.NewGoConverter(version)
		irResult, err := converter.ToIR(result)
		if err != nil {
			return fmt.Errorf("failed to convert to IR: %w", err)
		}

		var irExp exporter.IRExporter
		switch format {
		case "ir":
			irExp = &exporter.IRSummaryExporter{}
		case "ir-json":
			irExp = &exporter.IRJSONExporter{Indent: indent}
		}
		return irExp.FormatIR(irResult, w)
	}

	// Standard exporters
	var exp exporter.Exporter
	switch format {
	case "json":
		exp = &exporter.JSONExporter{Indent: indent}
	case "text":
		exp = &exporter.TextExporter{}
	case "csv":
		exp = &exporter.CSVExporter{}
	case "cytoscape":
		exp = &exporter.CytoscapeExporter{Indent: indent}
	case "dot":
		exp = &exporter.DOTExporter{}
	default:
		return fmt.Errorf("unknown format: %s", format)
	}

	return exp.Format(result, w)
}

// formatGoOutputWithWriter is a helper that formats output with an existing writer
func formatGoOutputWithWriter(result *golang.AnalysisResult, format string, indent bool, w *os.File) error {
	var exp exporter.Exporter
	switch format {
	case "json":
		exp = &exporter.JSONExporter{Indent: indent}
	case "text":
		exp = &exporter.TextExporter{}
	case "csv":
		exp = &exporter.CSVExporter{}
	case "cytoscape":
		exp = &exporter.CytoscapeExporter{Indent: indent}
	case "dot":
		exp = &exporter.DOTExporter{}
	default:
		return fmt.Errorf("unknown format: %s", format)
	}
	return exp.Format(result, w)
}

// runJavaAnalysis performs Java source code analysis
func runJavaAnalysis(dir, format, output string, indent bool) error {
	fmt.Fprintf(os.Stderr, "Analyzing Java source code in %s...\n", dir)

	// Create Java analyzer
	analyzer := java.NewAnalyzer()

	// Run analysis
	result, err := analyzer.Analyze(dir, "")
	if err != nil {
		return fmt.Errorf("Java analysis failed: %w", err)
	}

	fmt.Fprintf(os.Stderr, "Java analysis complete!\n\n")

	// Determine output writer
	var w *os.File
	if output == "" {
		w = os.Stdout
	} else {
		w, err = os.Create(output)
		if err != nil {
			return fmt.Errorf("failed to create output file: %w", err)
		}
		defer w.Close()
	}

	// Handle IR formats using Java converter
	if format == "ir" || format == "ir-json" {
		converter := ir.NewJavaConverter(version)
		irResult, err := converter.ToIR(result)
		if err != nil {
			return fmt.Errorf("failed to convert to IR: %w", err)
		}

		var irExp exporter.IRExporter
		switch format {
		case "ir":
			irExp = &exporter.IRSummaryExporter{}
		case "ir-json":
			irExp = &exporter.IRJSONExporter{Indent: indent}
		}
		return irExp.FormatIR(irResult, w)
	}

	// For standard formats, convert to Go format for compatibility
	goResult := convertToGoFormat(result)
	return formatGoOutputWithWriter(goResult, format, indent, w)
}

// convertToGoFormat converts common.AnalysisResult to golang.AnalysisResult
func convertToGoFormat(result *common.AnalysisResult) *golang.AnalysisResult {
	goResult := &golang.AnalysisResult{
		Packages: make([]*golang.PackageInfo, 0, len(result.Packages)),
		Statistics: golang.Statistics{
			NumPackages:   result.Statistics.NumPackages,
			NumStructs:    result.Statistics.NumStructs,
			NumInterfaces: result.Statistics.NumInterfaces,
			NumFunctions:  result.Statistics.NumFunctions,
			NumCallEdges:  result.Statistics.NumCallEdges,
		},
	}

	// Convert packages
	for _, pkg := range result.Packages {
		goPkg := &golang.PackageInfo{
			PkgPath:    pkg.PkgPath,
			Name:       pkg.Name,
			Files:      pkg.Files,
			Structs:    make([]golang.TypeInfo, 0, len(pkg.Structs)),
			Interfaces: make([]golang.TypeInfo, 0, len(pkg.Interfaces)),
			Functions:  make([]golang.FunctionInfo, 0, len(pkg.Functions)),
		}

		for _, s := range pkg.Structs {
			goType := golang.TypeInfo{
				Name:     s.Name,
				PkgPath:  s.PkgPath,
				Position: s.Position,
				Methods:  make([]golang.FunctionInfo, 0, len(s.Methods)),
			}
			for _, m := range s.Methods {
				goType.Methods = append(goType.Methods, golang.FunctionInfo{
					Name:      m.Name,
					Signature: m.Signature,
					Position:  m.Position,
					Receiver:  m.Receiver,
				})
			}
			goPkg.Structs = append(goPkg.Structs, goType)
		}

		for _, i := range pkg.Interfaces {
			goType := golang.TypeInfo{
				Name:     i.Name,
				PkgPath:  i.PkgPath,
				Position: i.Position,
				Methods:  make([]golang.FunctionInfo, 0, len(i.Methods)),
			}
			for _, m := range i.Methods {
				goType.Methods = append(goType.Methods, golang.FunctionInfo{
					Name:      m.Name,
					Signature: m.Signature,
					Position:  m.Position,
					Receiver:  m.Receiver,
				})
			}
			goPkg.Interfaces = append(goPkg.Interfaces, goType)
		}

		for _, f := range pkg.Functions {
			goPkg.Functions = append(goPkg.Functions, golang.FunctionInfo{
				Name:      f.Name,
				Signature: f.Signature,
				Position:  f.Position,
				Receiver:  f.Receiver,
			})
		}

		goResult.Packages = append(goResult.Packages, goPkg)
	}

	// Convert call graph
	if result.CallGraph != nil {
		goResult.CallGraph = &golang.CallGraphInfo{
			Nodes: make([]golang.CallGraphNode, 0, len(result.CallGraph.Nodes)),
			Edges: make([]golang.CallGraphEdge, 0, len(result.CallGraph.Edges)),
		}

		for _, n := range result.CallGraph.Nodes {
			goResult.CallGraph.Nodes = append(goResult.CallGraph.Nodes, golang.CallGraphNode{
				ID:       n.ID,
				Function: n.Function,
				Package:  n.Package,
			})
		}

		for _, e := range result.CallGraph.Edges {
			goResult.CallGraph.Edges = append(goResult.CallGraph.Edges, golang.CallGraphEdge{
				From:     e.From,
				To:       e.To,
				Position: e.Position,
			})
		}
	}

	return goResult
}
