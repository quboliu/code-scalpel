package sandbox

import "context"

// NoopSandbox provides no sandboxing, useful for development/debugging.
type NoopSandbox struct{}

// Execute runs the function without any restrictions.
func (s *NoopSandbox) Execute(ctx context.Context, fn func() error) error {
	return fn()
}

// Mode returns "none".
func (s *NoopSandbox) Mode() string {
	return "none"
}
