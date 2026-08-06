// Package joern provides a Go shim for Joern CLI based analyzers.
package joern

import (
	"bytes"
	"context"
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/proto"
)

const analyzerVersion = "joern-v4-cpg-to-ir-v0.1"

// Joern analyzer registry keys.
const (
	KeyRust   = "joern-rust"
	KeyC      = "joern-c"
	KeyCpp    = "joern-cpp"
	KeyPython = "joern-python"
)

// DefaultExcludeRegex is the source-scoping pattern passed to every Joern
// frontend via --exclude-regex (rust2cpg / c2cpg.sh / pysrc2cpg all support it;
// probed read-only against the worker-joern image). Without it the frontend
// analyses the whole uploaded archive, so vendored deps / docs / tests drown
// the library graph (audit A3: fastapi 44/1129 lib files, redis 421/608 vendored).
//
// The regex is matched against the path relative to the input dir using Java
// String.matches (full match), so it is written as a full-match pattern. The
// trailing (/.*)? anchors directory-segment boundaries so "depsolver.c" does
// NOT match the "deps" segment.
//
// Two tiers (both excluded by default; the second tier is the adjustable one):
//   - hard: dependency / build-output directories;
//   - soft (documentation / examples / tests — not library source): set a
//     narrower ExcludeRegex to keep them if a project needs them analyzed.
//
// To disable source-scoping entirely, set ExcludeRegex to a never-matching
// pattern such as "$^" (an empty value is treated as "use this default").
const DefaultExcludeRegex = `(.*/)?(\.git|node_modules|vendor|deps|third_party|third-party|dist|build|target|out|bin|obj|__pycache__|\.venv|venv|site-packages|docs|docs_src|doc|examples|example|samples|sample|benchmarks|benchmark|benches|bench|tests|test|testdata|fuzz)(/.*)?`

// JoernConfig configures the Joern CLI subprocesses.
type JoernConfig struct {
	JoernBin    string
	ScriptPath  string
	FrontendDir string
	HeapMax     string
	Timeout     time.Duration
	// ExcludeRegex is forwarded to the frontend as --exclude-regex for
	// source-scoping (audit A3). Empty means "use DefaultExcludeRegex"; set a
	// never-matching pattern (e.g. "$^") to disable exclusion entirely.
	ExcludeRegex string
}

// DefaultConfig returns production defaults for the worker-joern image.
func DefaultConfig() JoernConfig {
	return JoernConfig{
		JoernBin:     "/opt/joern/joern-cli/joern",
		ScriptPath:   "/opt/cpg-to-ir.sc",
		FrontendDir:  "/opt/joern/joern-cli",
		HeapMax:      "4G",
		Timeout:      60 * time.Minute,
		ExcludeRegex: DefaultExcludeRegex,
	}
}

// JoernAnalyzer forks a Joern frontend and then the cpg-to-ir.sc converter.
type JoernAnalyzer struct {
	language string
	key      string
	cfg      JoernConfig
}

// New creates a Joern analyzer for rust, c, cpp, or python.
func New(language string, cfg JoernConfig) (*JoernAnalyzer, error) {
	language = strings.ToLower(strings.TrimSpace(language))
	key, ok := keyForLanguage(language)
	if !ok {
		return nil, fmt.Errorf("unsupported joern language: %s", language)
	}
	return &JoernAnalyzer{
		language: language,
		key:      key,
		cfg:      withDefaults(cfg),
	}, nil
}

// MustNew creates a Joern analyzer and panics on unsupported language.
func MustNew(language string, cfg JoernConfig) *JoernAnalyzer {
	a, err := New(language, cfg)
	if err != nil {
		panic(err)
	}
	return a
}

// RegisterAll registers the four Joern-backed analyzer keys.
func RegisterAll(registry *analyzer.Registry, cfg JoernConfig) {
	if registry == nil {
		return
	}
	for _, lang := range []string{analyzer.LanguageRust, analyzer.LanguageC, analyzer.LanguageCpp, analyzer.LanguagePython} {
		registry.Register(MustNew(lang, cfg))
	}
}

// Language returns the analyzer registry key.
func (a *JoernAnalyzer) Language() string {
	return a.key
}

// SupportedExtensions returns source extensions handled by this analyzer.
func (a *JoernAnalyzer) SupportedExtensions() []string {
	switch a.language {
	case analyzer.LanguageRust:
		return []string{".rs"}
	case analyzer.LanguageC:
		return []string{".c", ".h"}
	case analyzer.LanguageCpp:
		return []string{".cc", ".cpp", ".cxx", ".hpp", ".hh", ".hxx", ".h"}
	case analyzer.LanguagePython:
		return []string{".py"}
	default:
		return nil
	}
}

// Analyze runs the language frontend, converts the CPG to IR proto, and unmarshals the result.
func (a *JoernAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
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

	tmpDir, err := os.MkdirTemp("", "codescalpel-joern-*")
	if err != nil {
		return nil, fmt.Errorf("create joern temp dir: %w", err)
	}
	defer os.RemoveAll(tmpDir)

	cpgPath := filepath.Join(tmpDir, "cpg.bin")
	outPath := filepath.Join(tmpDir, "ir.bin")

	if err := a.runFrontend(runCtx, rootDir, cpgPath); err != nil {
		if runCtx.Err() == context.DeadlineExceeded {
			return nil, fmt.Errorf("%s frontend timed out after %s: %w", a.key, timeout, runCtx.Err())
		}
		return nil, err
	}
	if err := a.runConverter(runCtx, cpgPath, outPath); err != nil {
		if runCtx.Err() == context.DeadlineExceeded {
			return nil, fmt.Errorf("%s converter timed out after %s: %w", a.key, timeout, runCtx.Err())
		}
		return nil, err
	}

	payload, err := os.ReadFile(outPath)
	if err != nil {
		return nil, fmt.Errorf("read joern IR proto %s: %w", outPath, err)
	}
	var result irv1.AnalysisResult
	if err := proto.Unmarshal(payload, &result); err != nil {
		return nil, fmt.Errorf("unmarshal joern IR proto (%d bytes): %w", len(payload), err)
	}
	if result.Language == "" {
		result.Language = a.language
	}
	if result.AnalyzerVersion == "" {
		result.AnalyzerVersion = analyzerVersion
	}
	return &result, nil
}

func (a *JoernAnalyzer) runFrontend(ctx context.Context, sourcePath, cpgPath string) error {
	frontend, args, err := a.frontendCommand(sourcePath, cpgPath)
	if err != nil {
		return err
	}
	stdout, stderr, err := a.runCommand(ctx, frontend, args...)
	if err != nil {
		return fmt.Errorf("run %s frontend %s: %w%s", a.key, filepath.Base(frontend), err, commandOutputSuffix(stdout, stderr))
	}
	if msg := strings.TrimSpace(stderr); msg != "" {
		log.Printf("%s frontend stderr: %s", a.key, trimOutput(msg))
	}
	if _, err := os.Stat(cpgPath); err != nil {
		return fmt.Errorf("%s frontend did not create cpg at %s: %w%s", a.key, cpgPath, err, commandOutputSuffix(stdout, stderr))
	}
	return nil
}

func (a *JoernAnalyzer) runConverter(ctx context.Context, cpgPath, outPath string) error {
	args := []string{
		"--script", a.cfg.ScriptPath,
		"--param", "cpgPath=" + cpgPath,
		"--param", "outPath=" + outPath,
		"--param", "language=" + a.language,
	}
	stdout, stderr, err := a.runCommand(ctx, a.cfg.JoernBin, args...)
	if err != nil {
		return fmt.Errorf("run %s converter: %w%s", a.key, err, commandOutputSuffix(stdout, stderr))
	}
	if msg := strings.TrimSpace(stderr); msg != "" {
		log.Printf("%s converter stderr: %s", a.key, trimOutput(msg))
	}
	if _, err := os.Stat(outPath); err != nil {
		return fmt.Errorf("%s converter did not create proto at %s: %w%s", a.key, outPath, err, commandOutputSuffix(stdout, stderr))
	}
	return nil
}

func (a *JoernAnalyzer) runCommand(ctx context.Context, name string, args ...string) (string, string, error) {
	cmd := exec.CommandContext(ctx, name, args...)
	var stdout bytes.Buffer
	var stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	cmd.Env = os.Environ()
	if strings.TrimSpace(a.cfg.HeapMax) != "" {
		cmd.Env = append(cmd.Env, "JAVA_OPTS=-Xmx"+a.cfg.HeapMax)
	}
	err := cmd.Run()
	return stdout.String(), stderr.String(), err
}

func (a *JoernAnalyzer) frontendCommand(sourcePath, cpgPath string) (string, []string, error) {
	var name string
	switch a.language {
	case analyzer.LanguageRust:
		name = "rust2cpg"
	case analyzer.LanguageC, analyzer.LanguageCpp:
		name = "c2cpg.sh"
	case analyzer.LanguagePython:
		name = "pysrc2cpg"
	default:
		return "", nil, fmt.Errorf("unsupported joern language: %s", a.language)
	}
	args := []string{sourcePath, "--output", cpgPath}
	if regex := strings.TrimSpace(a.cfg.ExcludeRegex); regex != "" {
		// Source-scoping (audit A3): keep the input dir positional first, then
		// append the exclude flag. All three frontends accept --exclude-regex.
		args = append(args, "--exclude-regex", regex)
	}
	return a.frontendPath(name), args, nil
}

func (a *JoernAnalyzer) frontendPath(name string) string {
	if filepath.IsAbs(name) || strings.TrimSpace(a.cfg.FrontendDir) == "" {
		return name
	}
	return filepath.Join(a.cfg.FrontendDir, name)
}

func withDefaults(cfg JoernConfig) JoernConfig {
	defaults := DefaultConfig()
	if cfg.JoernBin == "" {
		cfg.JoernBin = defaults.JoernBin
	}
	if cfg.ScriptPath == "" {
		cfg.ScriptPath = defaults.ScriptPath
	}
	if cfg.FrontendDir == "" {
		cfg.FrontendDir = defaults.FrontendDir
	}
	if cfg.HeapMax == "" {
		cfg.HeapMax = defaults.HeapMax
	}
	if cfg.Timeout == 0 {
		cfg.Timeout = defaults.Timeout
	}
	if cfg.ExcludeRegex == "" {
		cfg.ExcludeRegex = defaults.ExcludeRegex
	}
	return cfg
}

func keyForLanguage(language string) (string, bool) {
	switch language {
	case analyzer.LanguageRust:
		return KeyRust, true
	case analyzer.LanguageC:
		return KeyC, true
	case analyzer.LanguageCpp:
		return KeyCpp, true
	case analyzer.LanguagePython:
		return KeyPython, true
	default:
		return "", false
	}
}

func commandOutputSuffix(stdout, stderr string) string {
	parts := make([]string, 0, 2)
	if stdout = strings.TrimSpace(stdout); stdout != "" {
		parts = append(parts, "stdout: "+trimOutput(stdout))
	}
	if stderr = strings.TrimSpace(stderr); stderr != "" {
		parts = append(parts, "stderr: "+trimOutput(stderr))
	}
	if len(parts) == 0 {
		return ""
	}
	return ": " + strings.Join(parts, "; ")
}

func trimOutput(s string) string {
	const max = 4096
	if len(s) <= max {
		return s
	}
	return s[len(s)-max:]
}
