package javasoot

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

const analyzerVersion = "javasoot-w1"

// SootUpConfig configures the Java SootUp worker subprocess.
type SootUpConfig struct {
	JarPath string
	JavaCmd string
	HeapMax string
	Timeout time.Duration
}

// DefaultConfig returns production defaults for the worker-java-soot image.
func DefaultConfig() SootUpConfig {
	return SootUpConfig{
		JarPath: "/opt/sootup-worker.jar",
		JavaCmd: "java",
		HeapMax: "4G",
		Timeout: 30 * time.Minute,
	}
}

// SootupAnalyzer forks the SootUp Java fat jar and reads AnalysisResult proto bytes.
type SootupAnalyzer struct {
	cfg SootUpConfig
}

// New creates a SootUp analyzer.
func New(cfg SootUpConfig) *SootupAnalyzer {
	return &SootupAnalyzer{cfg: withDefaults(cfg)}
}

// Language returns the analyzer registry key.
func (a *SootupAnalyzer) Language() string {
	return "java-sootup"
}

// SupportedExtensions returns Java source and bytecode archive extensions.
func (a *SootupAnalyzer) SupportedExtensions() []string {
	return []string{".java", ".jar", ".class", ".war"}
}

// Analyze executes the Java worker against rootDir and unmarshals stdout as IR proto.
func (a *SootupAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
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

	args := make([]string, 0, 7)
	if strings.TrimSpace(a.cfg.HeapMax) != "" {
		args = append(args, "-Xmx"+a.cfg.HeapMax)
	}
	args = append(args, "-jar", a.cfg.JarPath, "--source", rootDir, "--emit", "proto")

	cmd := exec.CommandContext(runCtx, a.cfg.JavaCmd, args...)
	var stdout bytes.Buffer
	var stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	if err := cmd.Run(); err != nil {
		if runCtx.Err() == context.DeadlineExceeded {
			return nil, fmt.Errorf("java-sootup timed out after %s: %w", timeout, runCtx.Err())
		}
		return nil, fmt.Errorf("run java-sootup: %w%s", err, stderrSuffix(stderr.String()))
	}

	if msg := strings.TrimSpace(stderr.String()); msg != "" {
		log.Printf("java-sootup stderr: %s", msg)
	}

	var result irv1.AnalysisResult
	if err := proto.Unmarshal(stdout.Bytes(), &result); err != nil {
		return nil, fmt.Errorf("unmarshal java-sootup proto stdout (%d bytes): %w%s", stdout.Len(), err, stderrSuffix(stderr.String()))
	}
	if result.Language == "" {
		result.Language = analyzer.LanguageJava
	}
	if result.AnalyzerVersion == "" {
		result.AnalyzerVersion = analyzerVersion
	}
	return &result, nil
}

func withDefaults(cfg SootUpConfig) SootUpConfig {
	defaults := DefaultConfig()
	if cfg.JarPath == "" {
		cfg.JarPath = defaults.JarPath
	}
	if cfg.JavaCmd == "" {
		cfg.JavaCmd = defaults.JavaCmd
	}
	if cfg.HeapMax == "" {
		cfg.HeapMax = defaults.HeapMax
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
