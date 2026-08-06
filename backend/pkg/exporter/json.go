package exporter

import (
	"encoding/json"
	"io"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

// JSONExporter formats analysis results as JSON
type JSONExporter struct {
	Indent bool
}

// Format writes the analysis result as JSON to the writer
func (f *JSONExporter) Format(result *golang.AnalysisResult, w io.Writer) error {
	encoder := json.NewEncoder(w)
	if f.Indent {
		encoder.SetIndent("", "  ")
	}
	return encoder.Encode(result)
}
