// Package metrics provides Prometheus metrics for API and Worker services.
package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

const (
	namespace             = "codescalpel"
	metricsCatalogVersion = "v1.1-p0.4-design-r1"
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

	// HTTPRateLimitedTotal counts HTTP requests rejected by rate limiting.
	HTTPRateLimitedTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "http",
			Name:      "rate_limited_total",
			Help:      "Total number of HTTP requests rejected by rate limiting",
		},
		[]string{"scope"},
	)

	// HTTPRateLimitFailOpenTotal 记录限流后端故障时的 fail-open 放行次数。
	HTTPRateLimitFailOpenTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "http",
			Name:      "rate_limit_fail_open_total",
			Help:      "Total number of HTTP requests allowed because rate limit backend failed open",
		},
		[]string{"scope"},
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

	// WorkerPoolSize tracks the current worker pool size for a language.
	WorkerPoolSize = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "pool_size",
			Help:      "Current worker pool size by language",
		},
		[]string{"language"},
	)

	// WorkerPoolBusy tracks the number of busy workers in a language pool.
	WorkerPoolBusy = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "pool_busy",
			Help:      "Number of busy workers in the pool by language",
		},
		[]string{"language"},
	)

	// WorkerPoolTarget tracks the current autoscaler target size.
	WorkerPoolTarget = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "worker",
			Name:      "pool_target",
			Help:      "Current autoscaler target worker pool size by language",
		},
		[]string{"language"},
	)
)

// Artifact Metrics
var (
	ArtifactTrackRunsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "artifact",
			Name:      "track_runs_total",
			Help:      "Total number of artifact track runs by track and status",
		},
		[]string{"track", "status"},
	)

	ArtifactTrackDurationSeconds = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "artifact",
			Name:      "track_duration_seconds",
			Help:      "Artifact track processing duration in seconds",
			Buckets:   []float64{0.1, 0.5, 1, 5, 10, 30, 60, 120, 300, 600},
		},
		[]string{"track", "status"},
	)

	ArtifactTrackAttempts = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "artifact",
			Name:      "track_attempts",
			Help:      "Artifact track attempts observed at terminal handling",
			Buckets:   []float64{1, 2, 3, 5, 8},
		},
		[]string{"track", "status"},
	)
)

// Generation Metrics
var (
	// GenerationRunsProcessedTotal counts completed generation runs.
	GenerationRunsProcessedTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "generation",
			Name:      "runs_processed_total",
			Help:      "Total number of generation runs processed",
		},
		[]string{"status", "provider"},
	)

	// GenerationRunDuration measures generation run processing time.
	GenerationRunDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "generation",
			Name:      "run_duration_seconds",
			Help:      "Generation run processing duration in seconds",
			Buckets:   []float64{1, 5, 10, 30, 60, 120, 300, 600},
		},
		[]string{"provider"},
	)

	// GenerationRunsInProgress tracks the number of generation runs currently being processed.
	GenerationRunsInProgress = promauto.NewGauge(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "generation",
			Name:      "runs_in_progress",
			Help:      "Number of generation runs currently being processed",
		},
	)

	// GenerationRunQueueDepth tracks the number of pending generation runs.
	GenerationRunQueueDepth = promauto.NewGauge(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "generation",
			Name:      "run_queue_depth",
			Help:      "Number of pending generation runs in the queue",
		},
	)

	// GenerationTokensConsumedTotal counts model tokens consumed by provider, model, and token type.
	GenerationTokensConsumedTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "generation",
			Name:      "tokens_consumed_total",
			Help:      "Total generation tokens consumed",
		},
		[]string{"provider", "model", "token_type"},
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

	// GraphWriteWaitDuration measures how long workers wait for a Neo4j write slot.
	GraphWriteWaitDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "write_wait_duration_seconds",
			Help:      "Time spent waiting for a graph write slot",
			Buckets:   []float64{0.01, 0.1, 0.5, 1, 2, 5, 10, 30, 60},
		},
		[]string{"language"},
	)

	// GraphWriteSlotsHeld tracks the number of graph write slots held by this process.
	GraphWriteSlotsHeld = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "write_slots_held",
			Help:      "Number of graph write slots currently held by this process",
		},
		[]string{"language"},
	)

	// GraphWritePhase measures per-phase latency of the incremental graph write pipeline
	// (upsert_nodes / recreate_edges / detect_deletions).
	GraphWritePhase = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "write_phase_duration_seconds",
			Help:      "Duration of each phase of the incremental graph write pipeline",
			Buckets:   []float64{0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 120},
		},
		[]string{"phase"},
	)

	// GraphInsightsBuildDuration measures graph insight snapshot build latency.
	GraphInsightsBuildDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "insights_build_duration_seconds",
			Help:      "Graph insights snapshot build duration in seconds",
			Buckets:   []float64{0.1, 0.5, 1, 2, 5, 10, 20, 30, 60},
		},
		[]string{"result"},
	)

	// GraphInsightsSnapshotRequests tracks where graph insights were served from.
	GraphInsightsSnapshotRequests = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "insights_snapshot_requests_total",
			Help:      "Graph insights requests by response source",
		},
		[]string{"source"},
	)

	// GraphInsightsPrebuildTotal tracks background prebuild outcomes.
	GraphInsightsPrebuildTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "insights_prebuild_total",
			Help:      "Graph insights background prebuild attempts by language and result",
		},
		[]string{"language", "result"},
	)

	// GraphLayoutBuildDuration measures deterministic layout precompute latency.
	GraphLayoutBuildDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "layout_build_duration_seconds",
			Help:      "Deterministic graph layout build duration in seconds",
			Buckets:   []float64{0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600},
		},
		[]string{"result"},
	)

	// GraphLayoutNodeCount records the latest layout node count by result.
	GraphLayoutNodeCount = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "layout_node_count",
			Help:      "Latest deterministic layout node count",
		},
		[]string{"result"},
	)

	// GraphLayoutPrebuildTotal tracks background layout prebuild outcomes.
	GraphLayoutPrebuildTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "layout_prebuild_total",
			Help:      "Graph layout background prebuild attempts by language and result",
		},
		[]string{"language", "result"},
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

	// StorageDBOpenConnections tracks open DB connections by backing service.
	StorageDBOpenConnections = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "storage",
			Name:      "db_open_connections",
			Help:      "Open database connections by backing service",
		},
		[]string{"db"},
	)
)

// Agent Metrics
var (
	// AgentSessionsTotal counts completed agent sessions by status, strategy, and task type.
	AgentSessionsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "sessions_total",
			Help:      "Total number of agent sessions completed",
		},
		[]string{"status", "strategy", "task_type"},
	)

	// AgentSessionDuration measures agent session total duration.
	AgentSessionDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "session_duration_seconds",
			Help:      "Agent session total duration in seconds",
			Buckets:   []float64{1, 5, 10, 30, 60, 120, 300, 600},
		},
		[]string{"strategy", "task_type"},
	)

	// AgentSessionsInProgress tracks the number of agent sessions currently running.
	AgentSessionsInProgress = promauto.NewGauge(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "sessions_in_progress",
			Help:      "Number of agent sessions currently running",
		},
	)

	// AgentToolCallsTotal counts tool calls by tool name and status.
	AgentToolCallsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "tool_calls_total",
			Help:      "Total number of agent tool calls",
		},
		[]string{"tool_name", "status"},
	)

	// AgentToolCallDuration measures individual tool call duration.
	AgentToolCallDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "tool_call_duration_seconds",
			Help:      "Agent tool call duration in seconds",
			Buckets:   []float64{0.05, 0.1, 0.5, 1, 2, 5, 10, 30},
		},
		[]string{"tool_name"},
	)

	// AgentToolErrorsTotal counts tool call errors by tool name.
	AgentToolErrorsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "tool_errors_total",
			Help:      "Total number of agent tool call errors",
		},
		[]string{"tool_name"},
	)

	// AgentLLMCallsTotal counts LLM calls by phase and status.
	AgentLLMCallsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "llm_calls_total",
			Help:      "Total number of agent LLM calls",
		},
		[]string{"phase", "status"},
	)

	// AgentLLMCallDuration measures LLM call duration by phase.
	AgentLLMCallDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "llm_call_duration_seconds",
			Help:      "Agent LLM call duration in seconds",
			Buckets:   []float64{0.5, 1, 2, 5, 10, 20, 30, 60},
		},
		[]string{"phase"},
	)

	// AgentTokensConsumedTotal counts total tokens consumed by phase.
	AgentTokensConsumedTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "tokens_consumed_total",
			Help:      "Total tokens consumed by agent LLM calls",
		},
		[]string{"phase", "token_type"},
	)

	// AgentEventDropsTotal counts SSE events dropped due to slow subscribers.
	AgentEventDropsTotal = promauto.NewCounter(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "agent",
			Name:      "event_drops_total",
			Help:      "Total number of SSE events dropped due to slow subscribers",
		},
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

	// FilesCacheRequestsTotal counts file cache hits and misses by kind.
	FilesCacheRequestsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "files",
			Name:      "cache_requests_total",
			Help:      "Total file cache requests by kind and result",
		},
		[]string{"kind", "result"},
	)

	// GraphCacheRequestsTotal counts graph cache hits and misses.
	GraphCacheRequestsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "graph",
			Name:      "cache_requests_total",
			Help:      "Total graph cache requests by result",
		},
		[]string{"result"},
	)

	// MetricsCatalogVersion exposes the metrics catalog version as a gauge.
	MetricsCatalogVersion = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Name:      "metrics_catalog_version",
			Help:      "Metrics catalog version",
		},
		[]string{"version"},
	)
)

// Analysis Pipeline Metrics — instrument each stage of analyzeWithOpts().
var (
	// AnalysisStageDuration measures individual analysis pipeline stages.
	AnalysisStageDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "analysis",
			Name:      "stage_duration_seconds",
			Help:      "Duration of individual analysis pipeline stages",
			Buckets:   []float64{0.1, 0.5, 1, 2, 5, 10, 30, 60, 120},
		},
		[]string{"stage"},
	)

	// AnalysisResultSize records the size of analysis results.
	AnalysisResultSize = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: "analysis",
			Name:      "result_size",
			Help:      "Size of analysis results (nodes or edges)",
			Buckets:   []float64{10, 50, 100, 500, 1000, 5000, 10000, 50000},
		},
		[]string{"kind"},
	)
)

// SetBuildInfo sets the build info metric for a component.
func SetBuildInfo(version, component string) {
	BuildInfo.WithLabelValues(version, component).Set(1)
}

func init() {
	MetricsCatalogVersion.WithLabelValues(metricsCatalogVersion).Set(1)
}
