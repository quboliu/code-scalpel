package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

var (
	SandboxAnalysisDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "sandbox",
			Name:      "analysis_duration_seconds",
			Help:      "Sandboxed analysis duration in seconds.",
			Buckets:   []float64{0.1, 0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600},
		},
		[]string{"language", "mode"},
	)

	SandboxAnalysisKilledTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "sandbox",
			Name:      "analysis_killed_total",
			Help:      "Total sandboxed analyses killed or classified as resource/crash failures.",
		},
		[]string{"language", "reason"},
	)

	SandboxChildMaxRSSBytes = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "sandbox",
			Name:      "child_maxrss_bytes",
			Help:      "Maximum resident set size observed for analyze-runner child processes.",
		},
		[]string{"language"},
	)

	SandboxChildExitCode = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "sandbox",
			Name:      "child_exit_code",
			Help:      "Analyze-runner child process exit codes.",
		},
		[]string{"language", "code"},
	)
)
