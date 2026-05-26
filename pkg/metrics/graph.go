package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// Graph catalog metrics added for v1.1 P0.1 vocabulary rollout.
var (
	GraphNodesTotal = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "nodes_total",
			Help:      "Current active graph nodes by label",
		},
		[]string{"label"},
	)

	GraphEdgesTotal = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "edges_total",
			Help:      "Current active graph edges by edge kind",
		},
		[]string{"edge_kind"},
	)

	GraphQueryErrorsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "query_errors_total",
			Help:      "Total graph query failures by operation and error class",
		},
		[]string{"operation", "error_class"},
	)
)
