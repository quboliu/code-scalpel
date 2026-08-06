package agent

import "fmt"

// TransientError marks an error as transient (worth retrying).
// Implement this interface on errors that represent temporary failures
// like timeouts, connection resets, or EOF.
type TransientError interface {
	error
	IsTransient() bool
}

// ToolExecutionError wraps a tool execution failure with metadata.
type ToolExecutionError struct {
	ToolName  string
	Cause     error
	Transient bool
}

func (e *ToolExecutionError) Error() string {
	return fmt.Sprintf("tool %s: %v", e.ToolName, e.Cause)
}

func (e *ToolExecutionError) IsTransient() bool { return e.Transient }
func (e *ToolExecutionError) Unwrap() error     { return e.Cause }

// SynthesisError wraps a synthesis failure.
type SynthesisError struct {
	Cause error
}

func (e *SynthesisError) Error() string {
	return fmt.Sprintf("synthesis failed: %v", e.Cause)
}

func (e *SynthesisError) Unwrap() error { return e.Cause }
