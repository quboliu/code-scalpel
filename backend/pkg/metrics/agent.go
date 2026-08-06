package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// Agent graph-first metrics added for v1.1 P0.3.
var (
	AgentGraphFirstRatio = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "graph_first_ratio",
			Help:      "Ratio of sessions that choose graph tools before file tools",
		},
		[]string{"task_type"},
	)

	AgentToolCallsPerSession = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "tool_calls_per_session",
			Help:      "Tool calls per agent session",
			Buckets:   []float64{1, 2, 3, 5, 8, 13, 21, 34, 55},
		},
		[]string{"task_type"},
	)
)
