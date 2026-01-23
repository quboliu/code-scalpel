package formatter

import (
	"io"

	"github.com/quboliu/code-scalpel/backend/analyzer"
)

// Formatter is the interface for all output formatters
type Formatter interface {
	Format(result *analyzer.AnalysisResult, w io.Writer) error
}
