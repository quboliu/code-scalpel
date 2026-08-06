package typescript

import (
	"bytes"
	"context"
	"fmt"
	"log"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/proto"
)

const analyzerVersion = "typescript-tsc-v1"

// TypeScriptConfig configures the Node.js TypeScript worker subprocess.
type TypeScriptConfig struct {
	NodeCmd    string
	ScriptPath string
	Timeout    time.Duration
}

// DefaultConfig returns production defaults for the worker-ts image.
func DefaultConfig() TypeScriptConfig {
	return TypeScriptConfig{
		NodeCmd:    "node",
		ScriptPath: "/opt/worker-ts/index.js",
		Timeout:    30 * time.Minute,
	}
}

// Analyzer forks the Node.js TypeScript worker and reads AnalysisResult proto bytes.
type Analyzer struct {
	cfg TypeScriptConfig
}

// New creates a TypeScript analyzer.
func New(cfg TypeScriptConfig) *Analyzer {
	return &Analyzer{cfg: withDefaults(cfg)}
}

// Language returns the analyzer registry key.
func (a *Analyzer) Language() string {
	return "typescript-tsc"
}

// SupportedExtensions returns TypeScript and JavaScript source extensions.
func (a *Analyzer) SupportedExtensions() []string {
	return []string{".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".mjs", ".cjs"}
}

// Analyze executes the Node worker against rootDir and unmarshals stdout as IR proto.
func (a *Analyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	rootDir, err := filepath.Abs(rootDir)
	if err != nil {
		return nil, fmt.Errorf("resolve source path: %w", err)
	}

	timeout := a.cfg.Timeout
	if timeout <= 0 {
		timeout = DefaultConfig().Timeout
	}
	runCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	cmd := exec.CommandContext(runCtx, a.cfg.NodeCmd, a.cfg.ScriptPath, "--source", rootDir, "--emit", "proto")
	var stdout bytes.Buffer
	var stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	if err := cmd.Run(); err != nil {
		if runCtx.Err() == context.DeadlineExceeded {
			return nil, fmt.Errorf("typescript-tsc timed out after %s: %w", timeout, runCtx.Err())
		}
		return nil, fmt.Errorf("run typescript-tsc: %w%s", err, stderrSuffix(stderr.String()))
	}

	if msg := strings.TrimSpace(stderr.String()); msg != "" {
		log.Printf("typescript-tsc stderr: %s", msg)
	}

	var result irv1.AnalysisResult
	if err := proto.Unmarshal(stdout.Bytes(), &result); err != nil {
		return nil, fmt.Errorf("unmarshal typescript-tsc proto stdout (%d bytes): %w%s", stdout.Len(), err, stderrSuffix(stderr.String()))
	}
	if result.Language == "" {
		result.Language = analyzer.LanguageTypescript
	}
	if result.AnalyzerVersion == "" {
		result.AnalyzerVersion = analyzerVersion
	}
	return &result, nil
}

func withDefaults(cfg TypeScriptConfig) TypeScriptConfig {
	defaults := DefaultConfig()
	if cfg.NodeCmd == "" {
		cfg.NodeCmd = defaults.NodeCmd
	}
	if cfg.ScriptPath == "" {
		cfg.ScriptPath = defaults.ScriptPath
	}
	if cfg.Timeout == 0 {
		cfg.Timeout = defaults.Timeout
	}
	return cfg
}

func stderrSuffix(stderr string) string {
	stderr = strings.TrimSpace(stderr)
	if stderr == "" {
		return ""
	}
	if len(stderr) > 4096 {
		stderr = stderr[len(stderr)-4096:]
	}
	return ": stderr: " + stderr
}
