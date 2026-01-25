package sandbox

import (
	"context"
	"log/slog"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// ContainerSandbox is used when running inside a Docker container with seccomp profile.
// The actual sandboxing is done by Docker's security_opt; this just adds timeout.
type ContainerSandbox struct {
	config config.SandboxConfig
}

// NewContainerSandbox creates a new ContainerSandbox.
func NewContainerSandbox(cfg config.SandboxConfig) *ContainerSandbox {
	return &ContainerSandbox{config: cfg}
}

// Execute runs the function with timeout control.
// The container-level security (seccomp) is applied at Docker runtime.
func (s *ContainerSandbox) Execute(ctx context.Context, fn func() error) error {
	slog.Debug("container sandbox: seccomp applied at container level")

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

// Mode returns "container".
func (s *ContainerSandbox) Mode() string {
	return "container"
}
