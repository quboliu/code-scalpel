package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/bootstrap"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/graded"
	"github.com/quboliu/code-scalpel/backend/pkg/sandbox"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/proto"
)

type optionsAnalyzer interface {
	AnalyzeWithOptions(ctx context.Context, targetDir string, options json.RawMessage) (*irv1.AnalysisResult, error)
}

type cliConfig struct {
	language    string
	root        string
	optionsFile string
	out         string
	jobID       string
	projectID   string
	limits      resourceLimits
	flags       analyzer.EngineFlags

	testHang     bool
	testMemhog   bool
	testForkbomb bool
	testCrash    bool
	testProto    bool
	testExitCode int
	testPIDFile  string
}

func main() {
	os.Exit(run())
}

func run() int {
	cfg := parseFlags()

	if err := applyResourceLimits(cfg.limits); err != nil {
		fmt.Fprintf(os.Stderr, "apply resource limits: %v\n", err)
	}

	if exit := runHiddenTestMode(cfg); exit >= 0 {
		return exit
	}

	logger := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo}))
	registry := bootstrap.BuildRegistry(cfg.flags, logger)
	language := strings.ToLower(strings.TrimSpace(cfg.language))
	if language == "" {
		fmt.Fprintln(os.Stderr, "missing --language")
		return sandbox.RunnerExitAnalysisFailed
	}
	if strings.TrimSpace(cfg.root) == "" {
		fmt.Fprintln(os.Stderr, "missing --root")
		return sandbox.RunnerExitAnalysisFailed
	}
	if strings.TrimSpace(cfg.out) == "" {
		fmt.Fprintln(os.Stderr, "missing --out")
		return sandbox.RunnerExitAnalysisFailed
	}

	primary := analyzer.Resolve(registry, language, cfg.flags)
	if primary == nil {
		fmt.Fprintf(os.Stderr, "analyzer not found for language %q\n", language)
		return sandbox.RunnerExitAnalyzerNotFound
	}

	var options json.RawMessage
	if strings.TrimSpace(cfg.optionsFile) != "" {
		data, err := os.ReadFile(cfg.optionsFile)
		if err != nil {
			fmt.Fprintf(os.Stderr, "read options file: %v\n", err)
			return sandbox.RunnerExitAnalysisFailed
		}
		if len(data) > 0 && !json.Valid(data) {
			fmt.Fprintln(os.Stderr, "options file contains invalid JSON")
			return sandbox.RunnerExitAnalysisFailed
		}
		options = json.RawMessage(data)
	}

	ctx := context.Background()
	var (
		result *irv1.AnalysisResult
		err    error
	)
	// Wrap first so both the options and the plain path keep the structural
	// fallback (graded forwards AnalyzeWithOptions with the same degradation).
	az := graded.Wrap(primary, language)
	if optAz, ok := az.(optionsAnalyzer); ok && len(options) > 0 {
		result, err = optAz.AnalyzeWithOptions(ctx, cfg.root, options)
	} else {
		result, err = az.Analyze(ctx, cfg.root)
	}
	if err != nil {
		fmt.Fprintf(os.Stderr, "analyze %s: %v\n", language, err)
		return sandbox.RunnerExitAnalysisFailed
	}
	if result == nil {
		fmt.Fprintf(os.Stderr, "analyze %s returned nil result\n", language)
		return sandbox.RunnerExitAnalysisFailed
	}
	if strings.TrimSpace(result.ProjectId) == "" {
		result.ProjectId = cfg.projectID
	}
	if strings.TrimSpace(result.Language) == "" {
		result.Language = language
	}

	if err := writeProto(cfg.out, result); err != nil {
		fmt.Fprintf(os.Stderr, "write output proto: %v\n", err)
		return sandbox.RunnerExitAnalysisFailed
	}
	return sandbox.RunnerExitOK
}

func parseFlags() cliConfig {
	var cfg cliConfig
	flag.StringVar(&cfg.language, "language", "", "analysis language")
	flag.StringVar(&cfg.root, "root", "", "source root directory")
	flag.StringVar(&cfg.optionsFile, "options-file", "", "JSON options file")
	flag.StringVar(&cfg.out, "out", "", "output AnalysisResult proto file")
	flag.StringVar(&cfg.jobID, "job-id", "", "job identifier")
	flag.StringVar(&cfg.projectID, "project-id", "", "project identifier")
	flag.IntVar(&cfg.limits.cpuSeconds, "cpu-limit", 0, "RLIMIT_CPU seconds")
	flag.Int64Var(&cfg.limits.memoryBytes, "mem-limit", 0, "RLIMIT_AS/RLIMIT_DATA bytes")
	flag.IntVar(&cfg.limits.fileLimit, "file-limit", 0, "RLIMIT_NOFILE descriptors")
	flag.BoolVar(&cfg.flags.JavaEngine, "java-engine", envBool("CS_JAVA_ENGINE"), "enable JDT analyzer")
	flag.BoolVar(&cfg.flags.JavaEngineSoot, "java-engine-soot", envBool("CS_JAVA_ENGINE_SOOT"), "enable SootUp analyzer")
	flag.BoolVar(&cfg.flags.RustEngine, "rust-engine", envBool("CS_RUST_ENGINE"), "enable rust-analyzer")
	flag.BoolVar(&cfg.flags.TypescriptEngine, "typescript-engine", envBool("CS_TYPESCRIPT_ENGINE"), "enable TypeScript analyzer")
	flag.BoolVar(&cfg.flags.JoernEngine, "joern-engine", envBool("CS_JOERN_ENGINE"), "enable Joern analyzer")

	flag.BoolVar(&cfg.testHang, "test-hang", false, "hidden test mode: hang forever")
	flag.BoolVar(&cfg.testMemhog, "test-memhog", false, "hidden test mode: allocate until resource limit")
	flag.BoolVar(&cfg.testForkbomb, "test-forkbomb", false, "hidden test mode: spawn child sleepers and hang")
	flag.BoolVar(&cfg.testCrash, "test-crash", false, "hidden test mode: crash the process")
	flag.BoolVar(&cfg.testProto, "test-proto", false, "hidden test mode: write a small proto and exit 0")
	flag.IntVar(&cfg.testExitCode, "test-exit-code", -1, "hidden test mode: exit with code")
	flag.StringVar(&cfg.testPIDFile, "test-pid-file", "", "hidden test mode: write child pids")
	flag.Parse()
	return cfg
}

func runHiddenTestMode(cfg cliConfig) int {
	switch {
	case cfg.testExitCode >= 0:
		return cfg.testExitCode
	case cfg.testProto:
		language := strings.ToLower(strings.TrimSpace(cfg.language))
		if language == "" {
			language = analyzer.LanguageGo
		}
		result := &irv1.AnalysisResult{
			ProjectId:       cfg.projectID,
			Language:        language,
			AnalyzerVersion: "analyze-runner-test",
			Nodes: []*irv1.Node{{
				Id:   "test-node",
				Name: "test-node",
				Type: irv1.NodeType_NODE_TYPE_FUNCTION,
			}},
			Metrics: &irv1.AnalysisMetrics{TotalNodes: 1},
		}
		if err := writeProto(cfg.out, result); err != nil {
			fmt.Fprintf(os.Stderr, "write test proto: %v\n", err)
			return sandbox.RunnerExitAnalysisFailed
		}
		return sandbox.RunnerExitOK
	case cfg.testHang:
		runHang()
		return sandbox.RunnerExitOK
	case cfg.testMemhog:
		return runMemhog()
	case cfg.testForkbomb:
		return runForkbomb(cfg.testPIDFile)
	case cfg.testCrash:
		triggerCrash()
		return sandbox.RunnerExitOK
	default:
		return -1
	}
}

func writeProto(path string, result *irv1.AnalysisResult) error {
	if strings.TrimSpace(path) == "" {
		return fmt.Errorf("missing output path")
	}
	data, err := proto.Marshal(result)
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o600)
}

func envBool(name string) bool {
	value := strings.TrimSpace(os.Getenv(name))
	if value == "" {
		return false
	}
	parsed, err := strconv.ParseBool(value)
	return err == nil && parsed
}

func runHang() {
	for {
		time.Sleep(time.Hour)
	}
}
