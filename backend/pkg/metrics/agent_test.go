package metrics

import "testing"

func TestAgentV11Metrics(t *testing.T) {
	tests := []metricExpectation{
		{
			name:      "codescalpel_agent_graph_first_ratio",
			prefix:    "codescalpel_agent_",
			labels:    []string{"task_type"},
			collector: AgentGraphFirstRatio,
			touch:     func() { AgentGraphFirstRatio.WithLabelValues("debug").Set(0.8) },
		},
		{
			name:      "codescalpel_agent_tool_calls_per_session",
			prefix:    "codescalpel_agent_",
			labels:    []string{"task_type"},
			collector: AgentToolCallsPerSession,
			touch:     func() { AgentToolCallsPerSession.WithLabelValues("debug").Observe(4) },
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assertMetric(t, tt)
		})
	}
}
