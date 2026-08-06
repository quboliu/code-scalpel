// Package exporter provides output formatting capabilities for analysis results.
// It supports multiple output formats including JSON, CSV, DOT, RDF, and more.
package exporter

import (
	"io"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// Exporter is the interface for all output formatters
type Exporter interface {
	Format(result *golang.AnalysisResult, w io.Writer) error
}
