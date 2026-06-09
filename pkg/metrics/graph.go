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

	// GraphDuplicateNodeIDsTotal 统计写入前在单个 AnalysisResult 内检测到的"重复
	// node ID"个数（按 distinct id 计）。v1.3 IR 卫生收口新增；当前为 warn-only
	// 观测项（不 fail-closed），用于 host 在 live 栈判断是否有引擎产出重复 id，
	// 再决定是否将去重升级为 fail-closed。
	GraphDuplicateNodeIDsTotal = promauto.NewCounter(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "duplicate_node_ids_total",
			Help:      "Total distinct duplicate node IDs detected within a single analysis result before write (warn-only, not yet enforced)",
		},
	)
)
