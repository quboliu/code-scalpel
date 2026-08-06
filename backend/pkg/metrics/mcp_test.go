package metrics

import "testing"

func TestMCPV11Metrics(t *testing.T) {
	tests := []metricExpectation{
		{
			name:      "codescalpel_mcp_tool_invocations_total",
			prefix:    "codescalpel_mcp_",
			labels:    []string{"tool_name", "client_name", "status"},
			collector: MCPToolInvocationsTotal,
			touch:     func() { MCPToolInvocationsTotal.WithLabelValues("search_entities", "codex", "ok").Inc() },
		},
		{
			name:      "codescalpel_mcp_tool_invocation_duration_seconds",
			prefix:    "codescalpel_mcp_",
			labels:    []string{"tool_name"},
			collector: MCPToolInvocationDurationSeconds,
			touch:     func() { MCPToolInvocationDurationSeconds.WithLabelValues("search_entities").Observe(0.05) },
		},
		{
			name:      "codescalpel_mcp_initialize_total",
			prefix:    "codescalpel_mcp_",
			labels:    []string{"client_name", "version"},
			collector: MCPInitializeTotal,
			touch:     func() { MCPInitializeTotal.WithLabelValues("codex", "2026-05").Inc() },
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assertMetric(t, tt)
		})
	}
}
