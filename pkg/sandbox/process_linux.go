//go:build linux
// +build linux

package sandbox

import (
	"context"
	"fmt"
	"log/slog"
	"syscall"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// ProcessSandbox applies Linux resource limits (rlimit) to the current process.
// This provides basic protection against resource exhaustion attacks.
type ProcessSandbox struct {
	config config.SandboxConfig
}

// NewProcessSandbox creates a new ProcessSandbox.
func NewProcessSandbox(cfg config.SandboxConfig) *ProcessSandbox {
	return &ProcessSandbox{config: cfg}
}

// Execute runs the function with resource limits and timeout.
func (s *ProcessSandbox) Execute(ctx context.Context, fn func() error) error {
	// Apply resource limits
	if err := s.applyLimits(); err != nil {
		slog.Warn("failed to apply resource limits", "error", err)
		// Continue anyway - limits are best-effort on some systems
	}

	// Create timeout context
	ctx, cancel := context.WithTimeout(ctx, s.config.AnalysisTimeout)
	defer cancel()

	// Run in goroutine with result channel
	done := make(chan error, 1)
	go func() {
		defer func() {
			if r := recover(); r != nil {
				done <- fmt.Errorf("panic in sandbox: %v", r)
			}
		}()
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

// applyLimits sets Linux rlimits on the current process.
func (s *ProcessSandbox) applyLimits() error {
	var errs []error

	// CPU time limit (seconds)
	if s.config.CPUTimeLimit > 0 {
		cpuLimit := uint64(s.config.CPUTimeLimit)
		if err := syscall.Setrlimit(syscall.RLIMIT_CPU, &syscall.Rlimit{
			Cur: cpuLimit,
			Max: cpuLimit,
		}); err != nil {
			errs = append(errs, fmt.Errorf("RLIMIT_CPU: %w", err))
		}
	}

	// Virtual memory limit (bytes)
	if s.config.MemoryLimit > 0 {
		memLimit := uint64(s.config.MemoryLimit)
		if err := syscall.Setrlimit(syscall.RLIMIT_AS, &syscall.Rlimit{
			Cur: memLimit,
			Max: memLimit,
		}); err != nil {
			errs = append(errs, fmt.Errorf("RLIMIT_AS: %w", err))
		}
	}

	// File descriptor limit
	if s.config.FileLimit > 0 {
		fileLimit := uint64(s.config.FileLimit)
		if err := syscall.Setrlimit(syscall.RLIMIT_NOFILE, &syscall.Rlimit{
			Cur: fileLimit,
			Max: fileLimit,
		}); err != nil {
			errs = append(errs, fmt.Errorf("RLIMIT_NOFILE: %w", err))
		}
	}

	// Data segment limit
	if s.config.MemoryLimit > 0 {
		dataLimit := uint64(s.config.MemoryLimit)
		if err := syscall.Setrlimit(syscall.RLIMIT_DATA, &syscall.Rlimit{
			Cur: dataLimit,
			Max: dataLimit,
		}); err != nil {
			errs = append(errs, fmt.Errorf("RLIMIT_DATA: %w", err))
		}
	}

	if len(errs) > 0 {
		return fmt.Errorf("some limits failed: %v", errs)
	}
	return nil
}
