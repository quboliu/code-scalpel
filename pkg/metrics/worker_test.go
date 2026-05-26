package metrics

import "testing"

func TestWorkerFingerprintAndLockMetrics(t *testing.T) {
	tests := []metricExpectation{
		{
			name:      "codescalpel_worker_fingerprint_skip_total",
			prefix:    "codescalpel_worker_",
			labels:    []string{"language"},
			collector: WorkerFingerprintSkipTotal,
			touch:     func() { WorkerFingerprintSkipTotal.WithLabelValues("go").Inc() },
		},
		{
			name:      "codescalpel_worker_fingerprint_skip_ratio",
			prefix:    "codescalpel_worker_",
			labels:    []string{"language"},
			collector: WorkerFingerprintSkipRatio,
			touch:     func() { WorkerFingerprintSkipRatio.WithLabelValues("go").Set(0.5) },
		},
		{
			name:      "codescalpel_worker_fingerprint_compute_seconds",
			prefix:    "codescalpel_worker_",
			labels:    []string{"language"},
			collector: WorkerFingerprintComputeSeconds,
			touch:     func() { WorkerFingerprintComputeSeconds.WithLabelValues("go").Observe(0.01) },
		},
		{
			name:      "codescalpel_project_lock_heartbeat_failures_total",
			prefix:    "codescalpel_project_lock_",
			labels:    []string{"language"},
			collector: ProjectLockHeartbeatFailuresTotal,
			touch:     func() { ProjectLockHeartbeatFailuresTotal.WithLabelValues("go").Inc() },
		},
		{
			name:      "codescalpel_project_lock_held_duration_seconds",
			prefix:    "codescalpel_project_lock_",
			labels:    []string{"language"},
			collector: ProjectLockHeldDurationSeconds,
			touch:     func() { ProjectLockHeldDurationSeconds.WithLabelValues("go").Observe(1) },
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assertMetric(t, tt)
		})
	}
}
