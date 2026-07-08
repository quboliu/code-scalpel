package sandbox

import (
	"context"
	"log/slog"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/graded"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// InProcessRunner runs analyzers directly in the worker process. It is a
// development/test mode, not a production isolation boundary.
type InProcessRunner struct {
	registry *analyzer.Registry
	logger   *slog.Logger
}

func NewInProcessRunner(registry *analyzer.Registry, logger *slog.Logger) *InProcessRunner {
	if registry == nil {
		registry = analyzer.DefaultRegistry
	}
	if logger == nil {
		logger = slog.Default()
	}
	return &InProcessRunner{registry: registry, logger: logger}
}

func (r *InProcessRunner) Run(ctx context.Context, req AnalysisRequest) (*irv1.AnalysisResult, error) {
	startedAt := time.Now()
	language := strings.ToLower(strings.TrimSpace(req.Language))
	defer func() {
		metrics.SandboxAnalysisDuration.WithLabelValues(language, r.Mode()).Observe(time.Since(startedAt).Seconds())
	}()

	primary := analyzer.Resolve(r.registry, language, req.EngineFlags)
	if primary == nil {
		return nil, classify(ErrAnalyzerNotFound, "language=%s", language)
	}

	var (
		result *irv1.AnalysisResult
		err    error
	)
	// Wrap first so both the options and the plain path keep the structural
	// fallback (graded forwards AnalyzeWithOptions with the same degradation).
	az := graded.Wrap(primary, language)
	if optAz, ok := az.(OptionsAnalyzer); ok && len(req.Options) > 0 {
		result, err = optAz.AnalyzeWithOptions(ctx, req.RootDir, req.Options)
	} else {
		result, err = az.Analyze(ctx, req.RootDir)
	}
	if err != nil {
		return nil, classify(ErrAnalysisFailed, "%v", err)
	}
	return result, nil
}

func (r *InProcessRunner) Mode() string {
	return ModeInProcess
}
