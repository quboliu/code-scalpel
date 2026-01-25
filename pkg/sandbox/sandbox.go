// Package sandbox provides sandboxing capabilities for worker analysis execution.
package sandbox

import (
	"context"
	"errors"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// Common errors
var (
	ErrTimeout       = errors.New("analysis timed out")
	ErrResourceLimit = errors.New("resource limit exceeded")
	ErrUnknownMode   = errors.New("unknown sandbox mode")
)

// Sandbox defines the interface for executing code in a sandboxed environment.
type Sandbox interface {
	// Execute runs the given function in a sandboxed environment.
	// It applies resource limits and timeout controls.
	Execute(ctx context.Context, fn func() error) error

	// Mode returns the sandbox mode name.
	Mode() string
}

// New creates a new Sandbox based on the configuration.
// Supported modes: "none", "process", "container"
func New(cfg config.SandboxConfig) (Sandbox, error) {
	switch cfg.Mode {
	case "none", "":
		return &NoopSandbox{}, nil
	case "process":
		return NewProcessSandbox(cfg), nil
	case "container":
		return NewContainerSandbox(cfg), nil
	default:
		return nil, ErrUnknownMode
	}
}

// MustNew creates a new Sandbox and panics on error.
func MustNew(cfg config.SandboxConfig) Sandbox {
	s, err := New(cfg)
	if err != nil {
		panic(err)
	}
	return s
}
