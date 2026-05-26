package rustanalyzer

import (
	"context"
	"fmt"
	"net/url"
	"path/filepath"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// RustAnalyzerAnalyzer runs rust-analyzer and returns an empty W2 analysis result.
type RustAnalyzerAnalyzer struct {
	cfg RaConfig
}

// RaConfig configures rust-analyzer.
type RaConfig struct {
	RaCmd       string
	MaxMemoryMB int
}

// DefaultConfig returns production defaults for rust-analyzer.
func DefaultConfig() RaConfig {
	return RaConfig{
		RaCmd:       "rust-analyzer",
		MaxMemoryMB: 1024,
	}
}

// New creates a rust-analyzer analyzer.
func New(cfg RaConfig) *RustAnalyzerAnalyzer {
	return &RustAnalyzerAnalyzer{cfg: withDefaults(cfg)}
}

// Language returns the analyzer registry key.
func (a *RustAnalyzerAnalyzer) Language() string {
	return "rust-analyzer"
}

// SupportedExtensions returns Rust source file extensions.
func (a *RustAnalyzerAnalyzer) SupportedExtensions() []string {
	return []string{".rs"}
}

// Analyze starts rust-analyzer, initializes LSP, then returns an empty W2 IR.
func (a *RustAnalyzerAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	client, err := lsp.NewClient(a.cfg.RaCmd, nil)
	if err != nil {
		return nil, fmt.Errorf("start rust-analyzer: %w", err)
	}
	shutdown := true
	defer func() {
		if !shutdown {
			_ = client.Close()
		}
	}()

	rootURI, err := pathToFileURI(rootDir)
	if err != nil {
		_ = client.Close()
		shutdown = true
		return nil, err
	}
	if _, err := client.Initialize(ctx, rootURI, map[string]any{}); err != nil {
		_ = client.Close()
		shutdown = true
		return nil, fmt.Errorf("initialize rust-analyzer: %w", err)
	}
	if err := client.Shutdown(ctx); err != nil {
		shutdown = false
		return nil, fmt.Errorf("shutdown rust-analyzer: %w", err)
	}
	return &irv1.AnalysisResult{
		Language: "rust",
		Nodes:    []*irv1.Node{},
		Edges:    []*irv1.Edge{},
	}, nil
}

func withDefaults(cfg RaConfig) RaConfig {
	defaults := DefaultConfig()
	if cfg.RaCmd == "" {
		cfg.RaCmd = defaults.RaCmd
	}
	if cfg.MaxMemoryMB == 0 {
		cfg.MaxMemoryMB = defaults.MaxMemoryMB
	}
	return cfg
}

func pathToFileURI(path string) (string, error) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", fmt.Errorf("resolve root dir: %w", err)
	}
	return (&url.URL{Scheme: "file", Path: filepath.ToSlash(abs)}).String(), nil
}
