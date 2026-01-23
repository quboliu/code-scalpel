package main

import (
	"flag"
	"fmt"
	"os"

	"github.com/quboliu/code-scalpel/backend/analyzer"
	"github.com/quboliu/code-scalpel/backend/formatter"
)

func main() {
	// Command line flags
	dir := flag.String("dir", ".", "Target directory to analyze")
	pattern := flag.String("pattern", "./...", "Package pattern to load")
	format := flag.String("format", "text", `Output format:
    text            - Human-readable summary
    json            - Complete analysis result in JSON
    json-cg         - Call graph only in JSON
    csv             - Call graph as CSV (Caller,Callee,CallSite,...)
    triple-csv      - Standard triples CSV (Subject,Predicate,Object)
    cytoscape       - Cytoscape.js compatible JSON
    rdf             - Call graph as RDF/Turtle triples
    digraph         - Call graph for golang.org/x/tools/cmd/digraph
    template        - Call graph in human-readable template
    dot             - Call graph as Graphviz DOT
    dot-by-package  - Split DOT by package
    dot-depth       - Depth-filtered DOT`)
	output := flag.String("output", "", "Output file (default: stdout)")
	algorithm := flag.String("algorithm", "cha", "Call graph algorithm: cha, rta, static")
	indent := flag.Bool("indent", true, "Indent JSON output")

	// Call graph split options
	splitDir := flag.String("split-dir", "callgraph_split", "Directory for split call graph files")
	maxDepth := flag.Int("max-depth", 3, "Maximum depth for depth-filtered call graph")
	entryPoint := flag.String("entry", "", "Entry point pattern for depth-filtered call graph")

	// Template format options
	templateMaxFuncs := flag.Int("template-max-funcs", 20, "Max functions to show in template format (-1 for all)")
	templateMaxCalls := flag.Int("template-max-calls", 10, "Max calls per function in template format (-1 for all)")

	flag.Parse()

	// Run analysis
	result, err := runAnalysis(*dir, *pattern, *algorithm)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Analysis failed: %v\n", err)
		os.Exit(1)
	}

	// Format output
	if err := formatOutput(result, *format, *output, *indent, *splitDir, *maxDepth, *entryPoint, *templateMaxFuncs, *templateMaxCalls); err != nil {
		fmt.Fprintf(os.Stderr, "Formatting failed: %v\n", err)
		os.Exit(1)
	}
}

// runAnalysis performs the complete analysis
func runAnalysis(dir, pattern, algorithm string) (*analyzer.AnalysisResult, error) {
	fmt.Fprintf(os.Stderr, "Loading packages from %s with pattern %s...\n", dir, pattern)

	// Load packages
	pkgs, err := analyzer.LoadPackages(analyzer.LoadConfig{
		Dir:     dir,
		Pattern: pattern,
		Tests:   false,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to load packages: %w", err)
	}
	fmt.Fprintf(os.Stderr, "Loaded %d package(s)\n", len(pkgs))

	// Build SSA
	fmt.Fprintf(os.Stderr, "Building SSA...\n")
	prog, err := analyzer.BuildSSA(pkgs, analyzer.DefaultSSAConfig())
	if err != nil {
		return nil, fmt.Errorf("failed to build SSA: %w", err)
	}
	fmt.Fprintf(os.Stderr, "SSA built successfully\n")

	// Build call graph
	fmt.Fprintf(os.Stderr, "Building call graph using %s algorithm...\n", algorithm)
	var algo analyzer.CallGraphAlgorithm
	switch algorithm {
	case "cha":
		algo = analyzer.AlgorithmCHA
	case "rta":
		algo = analyzer.AlgorithmRTA
	case "static":
		algo = analyzer.AlgorithmStatic
	default:
		return nil, fmt.Errorf("unknown algorithm: %s", algorithm)
	}

	cg, err := analyzer.BuildCallGraph(prog, algo)
	if err != nil {
		return nil, fmt.Errorf("failed to build call graph: %w", err)
	}
	fmt.Fprintf(os.Stderr, "Call graph built with %d nodes\n", len(cg.Nodes))

	// Collect analysis data
	fmt.Fprintf(os.Stderr, "Collecting analysis data...\n")
	collector := analyzer.NewCollector(pkgs, prog, cg)
	result := collector.Collect()
	fmt.Fprintf(os.Stderr, "Analysis complete!\n\n")

	return result, nil
}

// formatOutput formats and writes the analysis result
func formatOutput(result *analyzer.AnalysisResult, format, output string, indent bool, splitDir string, maxDepth int, entryPoint string, templateMaxFuncs, templateMaxCalls int) error {
	var f formatter.Formatter

	switch format {
	case "json":
		f = &formatter.JSONFormatter{Indent: indent}
	case "text":
		f = &formatter.TextFormatter{}
	case "json-cg":
		f = &formatter.CallGraphJSONFormatter{Indent: indent}
	case "csv":
		f = &formatter.CSVFormatter{}
	case "triple-csv":
		f = &formatter.TripleCSVFormatter{}
	case "cytoscape":
		f = &formatter.CytoscapeFormatter{Indent: indent}
	case "rdf":
		f = &formatter.RDFFormatter{}
	case "digraph":
		f = &formatter.DigraphFormatter{}
	case "template":
		f = &formatter.TemplateFormatter{
			MaxFunctions:        templateMaxFuncs,
			MaxCallsPerFunction: templateMaxCalls,
		}
	case "dot":
		f = &formatter.DOTFormatter{}
	case "dot-by-package":
		f = &formatter.DOTSplitByPackageFormatter{OutputDir: splitDir}
	case "dot-depth":
		f = &formatter.DOTDepthFilterFormatter{MaxDepth: maxDepth, EntryPoint: entryPoint}
	default:
		return fmt.Errorf("unknown format: %s", format)
	}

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

	// Format and write
	return f.Format(result, w)
}
