// Package sandbox provides isolated execution for worker analysis jobs.
package sandbox

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

const (
	ModeInProcess  = "inprocess"
	ModeSubprocess = "subprocess"

	ExitOK               = 0
	ExitAnalyzerNotFound = 3
	ExitAnalysisFailed   = 4
	ExitResourceLimit    = 5

	RunnerExitOK               = ExitOK
	RunnerExitAnalyzerNotFound = ExitAnalyzerNotFound
	RunnerExitAnalysisFailed   = ExitAnalysisFailed
	RunnerExitResourceLimit    = ExitResourceLimit
)

var (
	ErrTimeout          = errors.New("analysis timed out")
	ErrResourceLimit    = errors.New("resource limit exceeded")
	ErrAnalyzerNotFound = errors.New("analyzer not found")
	ErrAnalysisFailed   = errors.New("analysis failed")
	ErrRunnerCrashed    = errors.New("analysis runner crashed")
	ErrUnknownMode      = errors.New("unknown sandbox mode")
)

// AnalysisRequest is the cross-executor contract: source directory in,
// protobuf IR result out.
type AnalysisRequest struct {
	Language    string
	RootDir     string
	Options     json.RawMessage
	JobID       string
	ProjectID   string
	EngineFlags analyzer.EngineFlags

	testMode     string
	testExitCode int
	testPIDFile  string
}

// AnalysisRunner executes a single analysis request.
type AnalysisRunner interface {
	Run(ctx context.Context, req AnalysisRequest) (*irv1.AnalysisResult, error)
	Mode() string
}

// OptionsAnalyzer mirrors analyzer implementations that accept per-job options.
type OptionsAnalyzer interface {
	analyzer.Analyzer
	AnalyzeWithOptions(ctx context.Context, rootDir string, options json.RawMessage) (*irv1.AnalysisResult, error)
}

// NewOptions carries runner dependencies that are not environment config.
type NewOptions struct {
	Registry *analyzer.Registry
	Logger   *slog.Logger
}

// New creates an analysis runner from config. Legacy mode values are mapped
// here so old env values do not resurrect the removed rlimit-on-worker path.
func New(cfg config.SandboxConfig, opts NewOptions) (AnalysisRunner, error) {
	mode := normalizeMode(cfg.Mode)
	switch mode {
	case ModeInProcess:
		return NewInProcessRunner(opts.Registry, opts.Logger), nil
	case ModeSubprocess:
		return NewSubprocessRunner(cfg, opts.Logger), nil
	default:
		return nil, fmt.Errorf("%w: %s", ErrUnknownMode, cfg.Mode)
	}
}

// MustNew creates a new runner and panics on error.
func MustNew(cfg config.SandboxConfig, opts NewOptions) AnalysisRunner {
	runner, err := New(cfg, opts)
	if err != nil {
		panic(err)
	}
	return runner
}

func normalizeMode(mode string) string {
	switch strings.ToLower(strings.TrimSpace(mode)) {
	case "", "process", "container", ModeSubprocess:
		return ModeSubprocess
	case "none", ModeInProcess:
		return ModeInProcess
	default:
		return strings.ToLower(strings.TrimSpace(mode))
	}
}

func classify(sentinel error, format string, args ...any) error {
	return fmt.Errorf("%w: %s", sentinel, fmt.Sprintf(format, args...))
}
