// Package analyzer provides a unified interface for multi-language code analysis.
package analyzer

import (
	"context"
	"fmt"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// Supported languages
const (
	LanguageGo         = "go"
	LanguageJava       = "java"
	LanguagePython     = "python"
	LanguageC          = "c"
	LanguageCpp        = "cpp"
	LanguageRust       = "rust"
	LanguageTypescript = "typescript"
	LanguageJavascript = "javascript"
	LanguagePolyglot   = "polyglot"
)

// SupportedLanguages returns all supported language identifiers.
func SupportedLanguages() []string {
	return []string{LanguageGo, LanguageJava, LanguagePython, LanguageC, LanguageCpp, LanguageRust, LanguageTypescript, LanguageJavascript, LanguagePolyglot}
}

// Analyzer defines the interface for language-specific code analyzers.
type Analyzer interface {
	// Language returns the language identifier (e.g., "go", "java").
	Language() string

	// Analyze performs static analysis on the given directory.
	// It extracts nodes (packages, classes, functions) and edges (calls, imports).
	Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error)

	// SupportedExtensions returns file extensions this analyzer handles.
	SupportedExtensions() []string
}

// Result wraps the analysis result with metadata.
type Result struct {
	*irv1.AnalysisResult
	Language  string
	RootDir   string
	FileCount int
}

// ErrUnsupportedLanguage is returned when a language is not supported.
type ErrUnsupportedLanguage struct {
	Language string
}

func (e ErrUnsupportedLanguage) Error() string {
	return fmt.Sprintf("unsupported language: %s", e.Language)
}
