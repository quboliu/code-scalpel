package ir

import (
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// GoConverter converts Go analysis results to standard IR
type GoConverter struct {
	version string
}

// NewGoConverter creates a new Go converter with version info
func NewGoConverter(version string) *GoConverter {
	return &GoConverter{version: version}
}

// Language returns "go"
func (c *GoConverter) Language() string {
	return "go"
}

// ToIR converts golang.AnalysisResult to irv1.AnalysisResult
func (c *GoConverter) ToIR(result interface{}) (*irv1.AnalysisResult, error) {
	goResult, ok := result.(*golang.AnalysisResult)
	if !ok {
		return nil, fmt.Errorf("expected *golang.AnalysisResult, got %T", result)
	}
	return golang.ToIR(goResult, c.version)
}
