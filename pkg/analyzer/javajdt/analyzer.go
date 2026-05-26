package javajdt

import (
	"context"
	"fmt"
	"net/url"
	"path/filepath"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// JdtAnalyzer runs Eclipse JDT LS and returns an empty W2 analysis result.
type JdtAnalyzer struct {
	cfg JdtConfig
}

// JdtConfig configures the Java JDT language server process.
type JdtConfig struct {
	JdtLsHome string
	JavaCmd   string
	Workspace string
	HeapMax   string
}

// DefaultConfig returns production defaults for the worker-java container.
func DefaultConfig() JdtConfig {
	return JdtConfig{
		JdtLsHome: "/opt/jdt.ls",
		JavaCmd:   "java",
		Workspace: "/tmp/jdt-workspace",
		HeapMax:   "512m",
	}
}

// New creates a Java JDT analyzer.
func New(cfg JdtConfig) *JdtAnalyzer {
	return &JdtAnalyzer{cfg: withDefaults(cfg)}
}

// Language returns the analyzer registry key.
func (a *JdtAnalyzer) Language() string {
	return "java-jdt"
}

// SupportedExtensions returns Java source file extensions.
func (a *JdtAnalyzer) SupportedExtensions() []string {
	return []string{".java"}
}

// Analyze starts jdt.ls, initializes LSP, then returns an empty W2 IR.
func (a *JdtAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	cmd, args, err := buildJdtCommand(a.cfg)
	if err != nil {
		return nil, err
	}
	client, err := lsp.NewClient(cmd, args)
	if err != nil {
		return nil, fmt.Errorf("start jdt.ls: %w", err)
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
		return nil, fmt.Errorf("initialize jdt.ls: %w", err)
	}
	if err := client.Shutdown(ctx); err != nil {
		shutdown = false
		return nil, fmt.Errorf("shutdown jdt.ls: %w", err)
	}
	return &irv1.AnalysisResult{
		Language: "java",
		Nodes:    []*irv1.Node{},
		Edges:    []*irv1.Edge{},
	}, nil
}

func withDefaults(cfg JdtConfig) JdtConfig {
	defaults := DefaultConfig()
	if cfg.JdtLsHome == "" {
		cfg.JdtLsHome = defaults.JdtLsHome
	}
	if cfg.JavaCmd == "" {
		cfg.JavaCmd = defaults.JavaCmd
	}
	if cfg.Workspace == "" {
		cfg.Workspace = defaults.Workspace
	}
	if cfg.HeapMax == "" {
		cfg.HeapMax = defaults.HeapMax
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
