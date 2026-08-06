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

func runLegacyAnalysisCLI(args []string) error {
	fs := flag.NewFlagSet("code-scalpel", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)

	lang := fs.String("lang", "go", "Language to analyze: go, java")
	dir := fs.String("dir", ".", "Target directory to analyze")
	pattern := fs.String("pattern", "./...", "Package pattern to load (Go only)")
	format := fs.String("format", "text", `Output format:
    text            - Human-readable summary
    json            - Complete analysis result in JSON
    csv             - Call graph as CSV
    cytoscape       - Cytoscape.js compatible JSON
    dot             - Call graph as Graphviz DOT
    ir              - Standard IR summary (language-agnostic)
    ir-json         - Standard IR as JSON (for downstream processing)`)
	output := fs.String("output", "", "Output file (default: stdout)")
	algorithm := fs.String("algorithm", "cha", "Call graph algorithm (Go only): cha, rta, static, vta")
	filterStdlib := fs.Bool("filter-stdlib", false, "Filter standard library functions from call graph")
	indent := fs.Bool("indent", true, "Indent JSON output")
	showVersion := fs.Bool("version", false, "Show version information")

	if err := fs.Parse(args); err != nil {
		return err
	}

	if *showVersion {
		fmt.Printf("code-scalpel version %s\n", version)
		return nil
	}

	switch *lang {
	case "go":
		return runGoAnalysis(*dir, *pattern, *algorithm, *format, *output, *indent, *filterStdlib)
	case "java":
		return runJavaAnalysis(*dir, *format, *output, *indent)
	default:
		return fmt.Errorf("unsupported language: %s", *lang)
	}
}

func runGoAnalysis(dir, pattern, algorithm, format, output string, indent, filterStdlib bool) error {
	fmt.Fprintf(os.Stderr, "Loading Go packages from %s with pattern %s...\n", dir, pattern)

	pkgs, err := golang.LoadPackages(golang.LoadConfig{
		Dir:     dir,
		Pattern: pattern,
		Tests:   false,
	})
	if err != nil {
		return fmt.Errorf("failed to load packages: %w", err)
	}
	fmt.Fprintf(os.Stderr, "Loaded %d package(s)\n", len(pkgs))

	fmt.Fprintf(os.Stderr, "Building SSA...\n")
	prog, err := golang.BuildSSA(pkgs, golang.DefaultSSAConfig())
	if err != nil {
		return fmt.Errorf("failed to build SSA: %w", err)
	}
	fmt.Fprintf(os.Stderr, "SSA built successfully\n")

	fmt.Fprintf(os.Stderr, "Building call graph using %s algorithm...\n", algorithm)
	var algo golang.CallGraphAlgorithm
	switch algorithm {
	case "cha":
		algo = golang.AlgorithmCHA
	case "rta":
		algo = golang.AlgorithmRTA
	case "static":
		algo = golang.AlgorithmStatic
	case "vta":
		algo = golang.AlgorithmVTA
	default:
		return fmt.Errorf("unknown algorithm: %s", algorithm)
	}

	cg, err := golang.BuildCallGraph(prog, algo)
	if err != nil {
		return fmt.Errorf("failed to build call graph: %w", err)
	}
	fmt.Fprintf(os.Stderr, "Call graph built with %d nodes\n", len(cg.Nodes))

	fmt.Fprintf(os.Stderr, "Collecting analysis data...\n")
	var collectorOpts []golang.CollectorOption
	if filterStdlib {
		collectorOpts = append(collectorOpts, golang.WithFilterPrefixes(golang.StdlibPrefixes))
	}
	collector := golang.NewCollector(pkgs, prog, cg, collectorOpts...)
	result := collector.Collect()
	fmt.Fprintf(os.Stderr, "Analysis complete!\n\n")

	return formatGoOutput(result, format, output, indent)
}

func formatGoOutput(result *golang.AnalysisResult, format, output string, indent bool) error {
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

func runJavaAnalysis(dir, format, output string, indent bool) error {
	fmt.Fprintf(os.Stderr, "Analyzing Java source code in %s...\n", dir)

	analyzer := java.NewAnalyzer()
	result, err := analyzer.Analyze(dir, "")
	if err != nil {
		return fmt.Errorf("java analysis failed: %w", err)
	}

	fmt.Fprintf(os.Stderr, "Java analysis complete!\n\n")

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

	goResult := convertToGoFormat(result)
	return formatGoOutputWithWriter(goResult, format, indent, w)
}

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
			goPkg.Structs = append(goPkg.Structs, golang.TypeInfo{
				Name:     s.Name,
				PkgPath:  s.PkgPath,
				Position: s.Position,
				Methods:  convertCommonFunctions(s.Methods),
			})
		}

		for _, i := range pkg.Interfaces {
			goPkg.Interfaces = append(goPkg.Interfaces, golang.TypeInfo{
				Name:     i.Name,
				PkgPath:  i.PkgPath,
				Position: i.Position,
				Methods:  convertCommonFunctions(i.Methods),
			})
		}

		for _, fn := range pkg.Functions {
			goPkg.Functions = append(goPkg.Functions, golang.FunctionInfo{
				Name:      fn.Name,
				Signature: fn.Signature,
				Position:  fn.Position,
				Receiver:  fn.Receiver,
			})
		}

		goResult.Packages = append(goResult.Packages, goPkg)
	}

	if result.CallGraph != nil {
		goResult.CallGraph = &golang.CallGraphInfo{
			Nodes: make([]golang.CallGraphNode, 0, len(result.CallGraph.Nodes)),
			Edges: make([]golang.CallGraphEdge, 0, len(result.CallGraph.Edges)),
		}
		for _, node := range result.CallGraph.Nodes {
			goResult.CallGraph.Nodes = append(goResult.CallGraph.Nodes, golang.CallGraphNode{
				ID:       node.ID,
				Function: node.Function,
				Package:  node.Package,
			})
		}
		for _, edge := range result.CallGraph.Edges {
			goResult.CallGraph.Edges = append(goResult.CallGraph.Edges, golang.CallGraphEdge{
				From:     edge.From,
				To:       edge.To,
				Position: edge.Position,
			})
		}
	}

	return goResult
}

func convertCommonFunctions(funcs []common.FunctionInfo) []golang.FunctionInfo {
	if len(funcs) == 0 {
		return nil
	}
	converted := make([]golang.FunctionInfo, 0, len(funcs))
	for _, fn := range funcs {
		converted = append(converted, golang.FunctionInfo{
			Name:      fn.Name,
			Signature: fn.Signature,
			Position:  fn.Position,
			Receiver:  fn.Receiver,
		})
	}
	return converted
}
