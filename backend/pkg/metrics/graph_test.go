package metrics

import "testing"

func TestGraphV11Metrics(t *testing.T) {
	tests := []metricExpectation{
		{
			name:      "codescalpel_graph_nodes_total",
			prefix:    "codescalpel_graph_",
			labels:    []string{"label"},
			collector: GraphNodesTotal,
			touch:     func() { GraphNodesTotal.WithLabelValues("Function").Set(1) },
		},
		{
			name:      "codescalpel_graph_edges_total",
			prefix:    "codescalpel_graph_",
			labels:    []string{"edge_kind"},
			collector: GraphEdgesTotal,
			touch:     func() { GraphEdgesTotal.WithLabelValues("CALLS").Set(1) },
		},
		{
			name:      "codescalpel_graph_query_errors_total",
			prefix:    "codescalpel_graph_",
			labels:    []string{"operation", "error_class"},
			collector: GraphQueryErrorsTotal,
			touch:     func() { GraphQueryErrorsTotal.WithLabelValues("search_entities", "timeout").Inc() },
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assertMetric(t, tt)
		})
	}
}
