// Package ir provides converters from language-specific analysis results
// to the standard Intermediate Representation (IR) format.
//
// The IR format is defined in proto/ir/v1/analysis.proto and is the
// canonical format for all downstream consumers (exporters, databases, etc.)
package ir

import (
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// Converter defines the interface for converting language-specific
// analysis results to the standard IR format.
type Converter interface {
	// ToIR converts a language-specific analysis result to standard IR.
	// The input type varies by language (e.g., *golang.AnalysisResult for Go).
	ToIR(result interface{}) (*irv1.AnalysisResult, error)

	// Language returns the name of the programming language this converter handles.
	Language() string
}

// Registry maintains a map of language-specific converters
type Registry struct {
	converters map[string]Converter
}

// NewRegistry creates a new converter registry
func NewRegistry() *Registry {
	return &Registry{
		converters: make(map[string]Converter),
	}
}

// Register adds a converter to the registry
func (r *Registry) Register(c Converter) {
	r.converters[c.Language()] = c
}

// Get returns the converter for the specified language
func (r *Registry) Get(language string) (Converter, bool) {
	c, ok := r.converters[language]
	return c, ok
}

// DefaultRegistry is the global registry with all built-in converters
var DefaultRegistry = NewRegistry()

func init() {
	// Register built-in converters
	DefaultRegistry.Register(&GoConverter{})
	DefaultRegistry.Register(&JavaConverter{})
}
