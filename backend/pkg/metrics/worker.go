package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// Worker fingerprint and project lock metrics added for v1.1 P0.2.
var (
	WorkerFingerprintSkipTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "fingerprint_skip_total",
			Help:      "Total unchanged analyses skipped after fingerprint comparison",
		},
		[]string{"language"},
	)

	WorkerFingerprintSkipRatio = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "fingerprint_skip_ratio",
			Help:      "Rolling ratio of fingerprint skips to total analyses",
		},
		[]string{"language"},
	)

	WorkerFingerprintComputeSeconds = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "fingerprint_compute_seconds",
			Help:      "Fingerprint computation duration in seconds",
			Buckets:   []float64{0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5},
		},
		[]string{"language"},
	)

	ProjectLockHeartbeatFailuresTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "project_lock",
			Name:      "heartbeat_failures_total",
			Help:      "Total project lock heartbeat failures",
		},
		[]string{"language"},
	)

	ProjectLockHeldDurationSeconds = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "project_lock",
			Name:      "held_duration_seconds",
			Help:      "Project lock held duration in seconds",
			Buckets:   []float64{0.1, 0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600},
		},
		[]string{"language"},
	)
)
