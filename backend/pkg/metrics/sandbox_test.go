package metrics

import "testing"

func TestSandboxMetrics(t *testing.T) {
	tests := []metricExpectation{
		{
			name:      "codescalpel_sandbox_analysis_duration_seconds",
			prefix:    "codescalpel_sandbox_",
			labels:    []string{"language", "mode"},
			collector: SandboxAnalysisDuration,
			touch:     func() { SandboxAnalysisDuration.WithLabelValues("go", "subprocess").Observe(0.1) },
		},
		{
			name:      "codescalpel_sandbox_analysis_killed_total",
			prefix:    "codescalpel_sandbox_",
			labels:    []string{"language", "reason"},
			collector: SandboxAnalysisKilledTotal,
			touch:     func() { SandboxAnalysisKilledTotal.WithLabelValues("go", "timeout").Inc() },
		},
		{
			name:      "codescalpel_sandbox_child_maxrss_bytes",
			prefix:    "codescalpel_sandbox_",
			labels:    []string{"language"},
			collector: SandboxChildMaxRSSBytes,
			touch:     func() { SandboxChildMaxRSSBytes.WithLabelValues("go").Set(1024) },
		},
		{
			name:      "codescalpel_sandbox_child_exit_code",
			prefix:    "codescalpel_sandbox_",
			labels:    []string{"language", "code"},
			collector: SandboxChildExitCode,
			touch:     func() { SandboxChildExitCode.WithLabelValues("go", "0").Inc() },
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assertMetric(t, tt)
		})
	}
}
