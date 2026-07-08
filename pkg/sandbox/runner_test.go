package sandbox

import (
	"io"
	"log/slog"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

func TestNewMapsLegacyModes(t *testing.T) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	tests := []struct {
		mode string
		want string
	}{
		{mode: "", want: ModeSubprocess},
		{mode: "process", want: ModeSubprocess},
		{mode: "container", want: ModeSubprocess},
		{mode: "none", want: ModeInProcess},
		{mode: ModeInProcess, want: ModeInProcess},
		{mode: ModeSubprocess, want: ModeSubprocess},
	}

	for _, tt := range tests {
		t.Run(tt.mode, func(t *testing.T) {
			runner, err := New(config.SandboxConfig{Mode: tt.mode}, NewOptions{Logger: logger})
			if err != nil {
				t.Fatalf("New() error = %v", err)
			}
			if runner.Mode() != tt.want {
				t.Fatalf("Mode() = %q, want %q", runner.Mode(), tt.want)
			}
		})
	}
}
