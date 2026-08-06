package sandbox

import (
	"bufio"
	"bytes"
	"context"
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/proto"
)

const defaultWaitDelay = 5 * time.Second

type SubprocessRunner struct {
	cfg    config.SandboxConfig
	path   string
	logger *slog.Logger
}

func NewSubprocessRunner(cfg config.SandboxConfig, logger *slog.Logger) *SubprocessRunner {
	path := strings.TrimSpace(cfg.AnalyzeRunnerPath)
	if path == "" {
		path = "/app/analyze-runner"
	}
	if logger == nil {
		logger = slog.Default()
	}
	return &SubprocessRunner{cfg: cfg, path: path, logger: logger}
}

func (r *SubprocessRunner) Run(ctx context.Context, req AnalysisRequest) (*irv1.AnalysisResult, error) {
	startedAt := time.Now()
	language := strings.ToLower(strings.TrimSpace(req.Language))
	defer func() {
		metrics.SandboxAnalysisDuration.WithLabelValues(language, r.Mode()).Observe(time.Since(startedAt).Seconds())
	}()

	outFile, err := os.CreateTemp("", "codescalpel-analysis-*.pb")
	if err != nil {
		return nil, classify(ErrRunnerCrashed, "create output file: %v", err)
	}
	outPath := outFile.Name()
	if err := outFile.Close(); err != nil {
		_ = os.Remove(outPath)
		return nil, classify(ErrRunnerCrashed, "close output file: %v", err)
	}
	defer os.Remove(outPath)

	var optionsPath string
	if len(req.Options) > 0 {
		optionsFile, err := os.CreateTemp("", "codescalpel-analysis-options-*.json")
		if err != nil {
			return nil, classify(ErrRunnerCrashed, "create options file: %v", err)
		}
		optionsPath = optionsFile.Name()
		if _, err := optionsFile.Write(req.Options); err != nil {
			_ = optionsFile.Close()
			_ = os.Remove(optionsPath)
			return nil, classify(ErrRunnerCrashed, "write options file: %v", err)
		}
		if err := optionsFile.Close(); err != nil {
			_ = os.Remove(optionsPath)
			return nil, classify(ErrRunnerCrashed, "close options file: %v", err)
		}
		defer os.Remove(optionsPath)
	}

	runCtx := ctx
	var cancel context.CancelFunc
	if r.cfg.AnalysisTimeout > 0 {
		runCtx, cancel = context.WithTimeout(ctx, r.cfg.AnalysisTimeout)
		defer cancel()
	}

	args := r.args(req, language, outPath, optionsPath)
	cmd := exec.CommandContext(runCtx, r.path, args...)
	configureSubprocessCommand(cmd)
	cmd.Cancel = func() error {
		return killSubprocess(cmd)
	}
	cmd.WaitDelay = defaultWaitDelay

	var stderr bytes.Buffer
	var stdout bytes.Buffer
	cmd.Stderr = &stderr
	cmd.Stdout = &stdout

	err = cmd.Run()
	stderrText := stderr.String()
	r.logStderr(req.JobID, stderrText)

	status := subprocessExitStatus(cmd.ProcessState)
	recordExitMetric(language, status)
	if status.maxRSSBytes > 0 {
		metrics.SandboxChildMaxRSSBytes.WithLabelValues(language).Set(float64(status.maxRSSBytes))
	}

	if runCtx.Err() != nil {
		metrics.SandboxAnalysisKilledTotal.WithLabelValues(language, "timeout").Inc()
		return nil, classify(ErrTimeout, "%v", runCtx.Err())
	}
	if err != nil {
		return nil, r.classifyExitError(language, err, status, stderrText)
	}

	data, err := os.ReadFile(outPath)
	if err != nil {
		return nil, classify(ErrRunnerCrashed, "read output: %v", err)
	}
	var result irv1.AnalysisResult
	if err := proto.Unmarshal(data, &result); err != nil {
		return nil, classify(ErrRunnerCrashed, "unmarshal output: %v", err)
	}
	return &result, nil
}

func (r *SubprocessRunner) args(req AnalysisRequest, language, outPath, optionsPath string) []string {
	args := []string{
		"--language", language,
		"--root", req.RootDir,
		"--out", outPath,
		"--cpu-limit", strconv.Itoa(r.cfg.CPUTimeLimit),
		"--mem-limit", strconv.FormatInt(r.cfg.MemoryLimit, 10),
		"--file-limit", strconv.Itoa(r.cfg.FileLimit),
		"--job-id", req.JobID,
		"--project-id", req.ProjectID,
		fmt.Sprintf("--java-engine=%t", req.EngineFlags.JavaEngine),
		fmt.Sprintf("--java-engine-soot=%t", req.EngineFlags.JavaEngineSoot),
		fmt.Sprintf("--rust-engine=%t", req.EngineFlags.RustEngine),
		fmt.Sprintf("--typescript-engine=%t", req.EngineFlags.TypescriptEngine),
		fmt.Sprintf("--joern-engine=%t", req.EngineFlags.JoernEngine),
	}
	if optionsPath != "" {
		args = append(args, "--options-file", optionsPath)
	}
	args = append(args, hiddenTestArgs(req)...)
	return args
}

func (r *SubprocessRunner) classifyExitError(language string, err error, status subprocessStatus, stderrText string) error {
	switch status.code {
	case ExitAnalyzerNotFound:
		return classify(ErrAnalyzerNotFound, "%v", err)
	case ExitAnalysisFailed:
		return classify(ErrAnalysisFailed, "%v", err)
	case ExitResourceLimit:
		metrics.SandboxAnalysisKilledTotal.WithLabelValues(language, "resource").Inc()
		return classify(ErrResourceLimit, "%v", err)
	}
	if status.resourceLimit || stderrLooksLikeResourceLimit(stderrText) {
		metrics.SandboxAnalysisKilledTotal.WithLabelValues(language, "resource").Inc()
		return classify(ErrResourceLimit, "%v", err)
	}
	metrics.SandboxAnalysisKilledTotal.WithLabelValues(language, "crash").Inc()
	return classify(ErrRunnerCrashed, "%v", err)
}

func (r *SubprocessRunner) logStderr(jobID, stderrText string) {
	if strings.TrimSpace(stderrText) == "" {
		return
	}
	scanner := bufio.NewScanner(strings.NewReader(stderrText))
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		r.logger.Warn("analyze-runner stderr", "job_id", jobID, "line", line)
	}
}

func (r *SubprocessRunner) Mode() string {
	return ModeSubprocess
}

func recordExitMetric(language string, status subprocessStatus) {
	label := status.label
	if label == "" {
		label = "unknown"
	}
	metrics.SandboxChildExitCode.WithLabelValues(language, label).Inc()
}

func stderrLooksLikeResourceLimit(stderrText string) bool {
	text := strings.ToLower(stderrText)
	for _, marker := range []string{
		"out of memory",
		"cannot allocate memory",
		"resource temporarily unavailable",
		"too many open files",
		"signal: killed",
	} {
		if strings.Contains(text, marker) {
			return true
		}
	}
	return false
}

func hiddenTestArgs(req AnalysisRequest) []string {
	switch req.testMode {
	case "hang":
		return []string{"--test-hang"}
	case "memhog":
		return []string{"--test-memhog"}
	case "forkbomb":
		args := []string{"--test-forkbomb"}
		if strings.TrimSpace(req.testPIDFile) != "" {
			args = append(args, "--test-pid-file", req.testPIDFile)
		}
		return args
	case "crash":
		return []string{"--test-crash"}
	case "proto":
		return []string{"--test-proto"}
	case "exit-code":
		return []string{"--test-exit-code", strconv.Itoa(req.testExitCode)}
	default:
		return nil
	}
}
