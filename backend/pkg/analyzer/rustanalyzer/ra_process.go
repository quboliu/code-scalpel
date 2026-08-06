package rustanalyzer

import "fmt"

const (
	// RustAnalyzerVersion follows deployments/docker/worker-rust/Dockerfile:
	// rust:1.93-slim-bookworm + rustup component add rust-analyzer.
	RustAnalyzerVersion = "rustup-component-rust-1.93"
)

func buildRustAnalyzerCommand(cfg RaConfig) (string, []string, error) {
	cfg = withDefaults(cfg)
	if cfg.RaCmd == "" {
		return "", nil, fmt.Errorf("rust-analyzer command is empty")
	}
	return cfg.RaCmd, nil, nil
}
