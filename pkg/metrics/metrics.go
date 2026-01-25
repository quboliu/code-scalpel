// Package metrics provides Prometheus metrics for API and Worker services.
package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

const (
	namespace = "codescalpel"
)

// HTTP Metrics (API Server)
var (
	// HTTPRequestsTotal counts HTTP requests by method, path, and status.
	HTTPRequestsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "http",
			Name:      "requests_total",
			Help:      "Total number of HTTP requests",
		},
		[]string{"method", "path", "status"},
	)

	// HTTPRequestDuration measures HTTP request latency.
	HTTPRequestDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "http",
			Name:      "request_duration_seconds",
			Help:      "HTTP request duration in seconds",
			Buckets:   []float64{0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10},
		},
		[]string{"method", "path"},
	)

	// HTTPRequestsInFlight tracks the number of in-flight HTTP requests.
	HTTPRequestsInFlight = promauto.NewGauge(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "http",
			Name:      "requests_in_flight",
			Help:      "Number of HTTP requests currently being processed",
		},
	)
)

// Worker Metrics
var (
	// JobsProcessedTotal counts completed analysis jobs.
	JobsProcessedTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "jobs_processed_total",
			Help:      "Total number of analysis jobs processed",
		},
		[]string{"status", "language"},
	)

	// JobDuration measures job processing time.
	JobDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "job_duration_seconds",
			Help:      "Job processing duration in seconds",
			Buckets:   []float64{1, 5, 10, 30, 60, 120, 300, 600},
		},
		[]string{"language"},
	)

	// JobsInProgress tracks the number of jobs currently being processed.
	JobsInProgress = promauto.NewGauge(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "jobs_in_progress",
			Help:      "Number of jobs currently being processed",
		},
	)

	// JobQueueDepth tracks the number of pending jobs in the queue.
	JobQueueDepth = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "job_queue_depth",
			Help:      "Number of pending jobs in the queue",
		},
		[]string{"language"},
	)

	// JobRetries counts job retry attempts.
	JobRetries = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "job_retries_total",
			Help:      "Total number of job retry attempts",
		},
		[]string{"language"},
	)
)

// Graph Metrics
var (
	// GraphNodesWritten counts nodes written to Neo4j.
	GraphNodesWritten = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "nodes_written_total",
			Help:      "Total number of graph nodes written",
		},
		[]string{"type"},
	)

	// GraphEdgesWritten counts edges written to Neo4j.
	GraphEdgesWritten = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "edges_written_total",
			Help:      "Total number of graph edges written",
		},
		[]string{"type"},
	)

	// GraphQueryDuration measures Neo4j query latency.
	GraphQueryDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "query_duration_seconds",
			Help:      "Graph query duration in seconds",
			Buckets:   []float64{0.01, 0.05, 0.1, 0.5, 1, 2, 5},
		},
		[]string{"operation"},
	)
)

// Storage Metrics
var (
	// S3OperationDuration measures S3 operation latency.
	S3OperationDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "storage",
			Name:      "s3_operation_duration_seconds",
			Help:      "S3 operation duration in seconds",
			Buckets:   []float64{0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10},
		},
		[]string{"operation"},
	)

	// S3BytesTransferred counts bytes transferred to/from S3.
	S3BytesTransferred = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "storage",
			Name:      "s3_bytes_transferred_total",
			Help:      "Total bytes transferred to/from S3",
		},
		[]string{"direction"}, // "upload" or "download"
	)
)

// Info Metric
var (
	// BuildInfo provides build information.
	BuildInfo = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Name:      "build_info",
			Help:      "Build information",
		},
		[]string{"version", "component"},
	)
)

// SetBuildInfo sets the build info metric for a component.
func SetBuildInfo(version, component string) {
	BuildInfo.WithLabelValues(version, component).Set(1)
}
