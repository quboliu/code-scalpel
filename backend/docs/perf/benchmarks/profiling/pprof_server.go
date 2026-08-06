//go:build pprof

// Package profiling registers net/http/pprof endpoints on a separate port.
// Build with: go build -tags pprof ./cmd/server
// Access at: http://localhost:6060/debug/pprof/
package profiling

import (
	"log/slog"
	"net/http"
	_ "net/http/pprof"
	"runtime"
)

func init() {
	// Enable block and mutex profiling for contention analysis
	runtime.SetBlockProfileRate(1)
	runtime.SetMutexProfileFraction(5)

	go func() {
		addr := ":6060"
		slog.Info("pprof server starting", "addr", addr)
		if err := http.ListenAndServe(addr, nil); err != nil {
			slog.Error("pprof server failed", "error", err)
		}
	}()
}
