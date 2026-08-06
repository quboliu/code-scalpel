package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// MCP metrics added for v1.1 P1.1.
var (
	MCPToolInvocationsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "mcp",
			Name:      "tool_invocations_total",
			Help:      "Total MCP tool invocations by tool, client, and status",
		},
		[]string{"tool_name", "client_name", "status"},
	)

	MCPToolInvocationDurationSeconds = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "mcp",
			Name:      "tool_invocation_duration_seconds",
			Help:      "MCP tool invocation duration in seconds",
			Buckets:   []float64{0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10},
		},
		[]string{"tool_name"},
	)

	MCPInitializeTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "mcp",
			Name:      "initialize_total",
			Help:      "Total MCP initialize requests by client and version",
		},
		[]string{"client_name", "version"},
	)
)
