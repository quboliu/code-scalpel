package formatter

import (
	"encoding/json"
	"io"

	"github.com/quboliu/code-scalpel/backend/analyzer"
)

// JSONFormatter formats analysis results as JSON
type JSONFormatter struct {
	Indent bool
}

// Format writes the analysis result as JSON to the writer
func (f *JSONFormatter) Format(result *analyzer.AnalysisResult, w io.Writer) error {
	encoder := json.NewEncoder(w)
	if f.Indent {
		encoder.SetIndent("", "  ")
	}
	return encoder.Encode(result)
}
