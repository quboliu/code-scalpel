// Java Analysis Worker
// Reads TARGET_DIR env var, analyzes Java code, and outputs standard IR JSON to stdout
package main

import (
	"fmt"
	"os"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/java"
	"github.com/quboliu/code-scalpel/backend/pkg/exporter"
	"github.com/quboliu/code-scalpel/backend/pkg/ir"
)

var version = "worker-v1"

func main() {
	targetDir := os.Getenv("TARGET_DIR")
	if targetDir == "" {
		fmt.Fprintln(os.Stderr, "Error: TARGET_DIR environment variable not set")
		os.Exit(1)
	}

	fmt.Fprintf(os.Stderr, "Worker-Java starting analysis on directory: %s\n", targetDir)

	// 1. Analyze
	analyzer := java.NewAnalyzer()
	javaResult, err := analyzer.Analyze(targetDir, "")
	if err != nil {
		fmt.Fprintf(os.Stderr, "Analysis failed: %v\n", err)
		os.Exit(1)
	}

	// 2. Convert to IR
	converter := ir.NewJavaConverter(version)
	irResult, err := converter.ToIR(javaResult)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Failed to convert to IR: %v\n", err)
		os.Exit(1)
	}

	// 3. Output to stdout (IR JSON)
	exporter := &exporter.IRJSONExporter{Indent: true}
	if err := exporter.FormatIR(irResult, os.Stdout); err != nil {
		fmt.Fprintf(os.Stderr, "Failed to output IR: %v\n", err)
		os.Exit(1)
	}
}
