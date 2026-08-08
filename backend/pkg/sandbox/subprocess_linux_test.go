//go:build linux

package sandbox

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

func TestSubprocessRunnerTimeoutKillsChild(t *testing.T) {
	runner := testSubprocessRunner(t, config.SandboxConfig{AnalysisTimeout: 250 * time.Millisecond})
	startedAt := time.Now()
	_, err := runner.Run(context.Background(), AnalysisRequest{
		Language: "go",
		RootDir:  t.TempDir(),
		testMode: "hang",
	})
	if !errors.Is(err, ErrTimeout) {
		t.Fatalf("Run() error = %v, want ErrTimeout", err)
	}
	if elapsed := time.Since(startedAt); elapsed > 3*time.Second {
		t.Fatalf("Run() returned after %s, want prompt timeout kill", elapsed)
	}
}

func TestSubprocessRunnerMemoryLimit(t *testing.T) {
	runner := testSubprocessRunner(t, config.SandboxConfig{
		AnalysisTimeout: 5 * time.Second,
		MemoryLimit:     256 << 20,
	})
	_, err := runner.Run(context.Background(), AnalysisRequest{
		Language: "go",
		RootDir:  t.TempDir(),
		testMode: "memhog",
	})
	if !errors.Is(err, ErrResourceLimit) {
		t.Fatalf("Run() error = %v, want ErrResourceLimit", err)
	}
}

func TestSubprocessRunnerForkbombProcessGroupCleanup(t *testing.T) {
	pidFile := filepath.Join(t.TempDir(), "children.txt")
	rootDir := t.TempDir()
	runner := testSubprocessRunner(t, config.SandboxConfig{AnalysisTimeout: 10 * time.Second})
	ctx, cancel := context.WithCancel(context.Background())
	runErr := make(chan error, 1)
	go func() {
		_, err := runner.Run(ctx, AnalysisRequest{
			Language:    "go",
			RootDir:     rootDir,
			testMode:    "forkbomb",
			testPIDFile: pidFile,
		})
		runErr <- err
	}()

	readinessDeadline := time.Now().Add(3 * time.Second)
	for {
		data, readErr := os.ReadFile(pidFile)
		if readErr == nil && len(strings.Fields(string(data))) == 8 {
			break
		}
		if readErr != nil && !errors.Is(readErr, os.ErrNotExist) {
			cancel()
			t.Fatalf("read pid file while waiting for readiness: %v", readErr)
		}
		if time.Now().After(readinessDeadline) {
			cancel()
			t.Fatalf("forkbomb test fixture did not become ready before %s", readinessDeadline.Format(time.RFC3339Nano))
		}
		time.Sleep(10 * time.Millisecond)
	}

	cancel()
	var err error
	select {
	case err = <-runErr:
	case <-time.After(3 * time.Second):
		t.Fatal("Run() did not return promptly after context cancellation")
	}
	if !errors.Is(err, ErrTimeout) {
		t.Fatalf("Run() error = %v, want ErrTimeout", err)
	}
	pids := readPIDs(t, pidFile)
	if len(pids) == 0 {
		t.Fatal("forkbomb test did not record child pids")
	}
	deadline := time.Now().Add(3 * time.Second)
	for _, pid := range pids {
		for processAlive(pid) && time.Now().Before(deadline) {
			time.Sleep(25 * time.Millisecond)
		}
		if processAlive(pid) {
			t.Fatalf("child pid %d still alive after process-group kill", pid)
		}
	}
}

func TestSubprocessRunnerCrashIsolation(t *testing.T) {
	runner := testSubprocessRunner(t, config.SandboxConfig{AnalysisTimeout: 5 * time.Second})
	_, err := runner.Run(context.Background(), AnalysisRequest{
		Language: "go",
		RootDir:  t.TempDir(),
		testMode: "crash",
	})
	if !errors.Is(err, ErrRunnerCrashed) {
		t.Fatalf("Run() error = %v, want ErrRunnerCrashed", err)
	}
}

func TestSubprocessRunnerExitCodeMapping(t *testing.T) {
	runner := testSubprocessRunner(t, config.SandboxConfig{AnalysisTimeout: 5 * time.Second})
	tests := []struct {
		name    string
		req     AnalysisRequest
		wantErr error
	}{
		{
			name: "zero",
			req: AnalysisRequest{
				Language:  "go",
				RootDir:   t.TempDir(),
				ProjectID: "project-zero",
				testMode:  "proto",
			},
		},
		{
			name: "analyzer not found",
			req: AnalysisRequest{
				Language:     "go",
				RootDir:      t.TempDir(),
				testMode:     "exit-code",
				testExitCode: RunnerExitAnalyzerNotFound,
			},
			wantErr: ErrAnalyzerNotFound,
		},
		{
			name: "analysis failed",
			req: AnalysisRequest{
				Language:     "go",
				RootDir:      t.TempDir(),
				testMode:     "exit-code",
				testExitCode: RunnerExitAnalysisFailed,
			},
			wantErr: ErrAnalysisFailed,
		},
		{
			name: "resource limit",
			req: AnalysisRequest{
				Language:     "go",
				RootDir:      t.TempDir(),
				testMode:     "exit-code",
				testExitCode: RunnerExitResourceLimit,
			},
			wantErr: ErrResourceLimit,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := runner.Run(context.Background(), tt.req)
			if tt.wantErr == nil {
				if err != nil {
					t.Fatalf("Run() error = %v, want nil", err)
				}
				if got == nil || got.GetProjectId() != tt.req.ProjectID {
					t.Fatalf("Run() result project_id = %q, want %q", got.GetProjectId(), tt.req.ProjectID)
				}
				return
			}
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("Run() error = %v, want %v", err, tt.wantErr)
			}
		})
	}
}

func TestSubprocessRunnerProtoRoundTrip(t *testing.T) {
	runner := testSubprocessRunner(t, config.SandboxConfig{AnalysisTimeout: 5 * time.Second})
	got, err := runner.Run(context.Background(), AnalysisRequest{
		Language:  "go",
		RootDir:   t.TempDir(),
		ProjectID: "roundtrip-project",
		testMode:  "proto",
	})
	if err != nil {
		t.Fatalf("Run() error = %v", err)
	}
	if got.GetProjectId() != "roundtrip-project" {
		t.Fatalf("project_id = %q, want roundtrip-project", got.GetProjectId())
	}
	if got.GetMetrics().GetTotalNodes() != 1 {
		t.Fatalf("total_nodes = %d, want 1", got.GetMetrics().GetTotalNodes())
	}
}

func testSubprocessRunner(t *testing.T, cfg config.SandboxConfig) *SubprocessRunner {
	t.Helper()
	cfg.Mode = ModeSubprocess
	cfg.AnalyzeRunnerPath = buildAnalyzeRunner(t)
	if cfg.CPUTimeLimit == 0 {
		cfg.CPUTimeLimit = 30
	}
	if cfg.MemoryLimit == 0 {
		cfg.MemoryLimit = 512 << 20
	}
	if cfg.FileLimit == 0 {
		cfg.FileLimit = 256
	}
	return NewSubprocessRunner(cfg, slog.New(slog.NewTextHandler(io.Discard, nil)))
}

func buildAnalyzeRunner(t *testing.T) string {
	t.Helper()
	_, file, _, ok := runtime.Caller(0)
	if !ok {
		t.Fatal("resolve test file path")
	}
	repoRoot := filepath.Clean(filepath.Join(filepath.Dir(file), "..", ".."))
	bin := filepath.Join(t.TempDir(), "analyze-runner")
	cmd := exec.Command("go", "build", "-o", bin, "./cmd/analyze-runner")
	cmd.Dir = repoRoot
	output, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("build analyze-runner: %v\n%s", err, output)
	}
	return bin
}

func readPIDs(t *testing.T, path string) []int {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read pid file: %v", err)
	}
	lines := strings.Fields(string(data))
	pids := make([]int, 0, len(lines))
	for _, line := range lines {
		pid, err := strconv.Atoi(line)
		if err != nil {
			t.Fatalf("parse pid %q: %v", line, err)
		}
		pids = append(pids, pid)
	}
	return pids
}

func processAlive(pid int) bool {
	err := syscall.Kill(pid, 0)
	return err == nil || errors.Is(err, syscall.EPERM)
}
