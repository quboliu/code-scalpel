//go:build !linux
// +build !linux

package sandbox

import (
	"context"
	"log/slog"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// ProcessSandbox on non-Linux systems falls back to timeout-only control.
type ProcessSandbox struct {
	config config.SandboxConfig
}

// NewProcessSandbox creates a new ProcessSandbox.
func NewProcessSandbox(cfg config.SandboxConfig) *ProcessSandbox {
	return &ProcessSandbox{config: cfg}
}

// Execute runs the function with timeout only (rlimit not available on this OS).
func (s *ProcessSandbox) Execute(ctx context.Context, fn func() error) error {
	slog.Warn("process sandbox: rlimit not available on this OS, using timeout only")

	// Create timeout context
	ctx, cancel := context.WithTimeout(ctx, s.config.AnalysisTimeout)
	defer cancel()

	// Run in goroutine with result channel
	done := make(chan error, 1)
	go func() {
		done <- fn()
	}()

	// Wait for completion or timeout
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		return ErrTimeout
	}
}

// Mode returns "process".
func (s *ProcessSandbox) Mode() string {
	return "process"
}
