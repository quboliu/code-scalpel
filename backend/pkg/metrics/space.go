// Package metrics: Space module storage metrics.
//
// task 202605240923-space-storage-m1-foundations (T11).
// Sixteen metrics tracking the four health planes of the Space storage stack:
// API, DB, object, collab. Cardinality discipline: project_id is bucketed
// (high-cardinality projects go into "hot" bucket), file_kind / route are
// finite enums.
package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

const spaceSubsystem = "space"

var (
	// SpaceAPIRequestDuration observes per-route latency for /space/* endpoints.
	SpaceAPIRequestDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "api_request_duration_seconds",
			Help:      "Space API request duration in seconds",
			Buckets:   []float64{0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0},
		},
		[]string{"route", "method", "status"},
	)

	// SpaceRevisionSizeBytes observes per-revision payload size (post-routing).
	SpaceRevisionSizeBytes = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "revision_size_bytes",
			Help:      "Size of a Space revision payload in bytes",
			Buckets:   prometheus.ExponentialBuckets(1024, 4, 10), // 1 KB → 256 MB
		},
		[]string{"file_kind"},
	)

	// SpaceBlobStorageBytes is a gauge of aggregate blob storage by class.
	SpaceBlobStorageBytes = promauto.NewGaugeVec(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "blob_storage_bytes",
			Help:      "Aggregate Space blob storage usage in bytes",
		},
		[]string{"storage_class"}, // inline | object
	)

	// SpaceOptimisticConflictTotal counts CAS / version conflicts on writes.
	SpaceOptimisticConflictTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "optimistic_conflict_total",
			Help:      "Number of optimistic-lock conflicts on Space mutations",
		},
		[]string{"route"},
	)

	// SpaceBlobUploadTotal counts CAS upload outcomes (hit = dedup, miss = new).
	SpaceBlobUploadTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "blob_upload_total",
			Help:      "Outcomes of Space blob upload init (CAS dedup)",
		},
		[]string{"outcome"}, // hit | miss | error
	)

	// SpaceObjectStateTotal counts blob lifecycle transitions.
	SpaceObjectStateTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "object_state_total",
			Help:      "Space blob lifecycle transitions",
		},
		[]string{"transition"}, // pending_to_committed | committed_to_orphaned | orphan_gc
	)

	// SpaceMultipartActive is the live count of in-flight multipart uploads.
	SpaceMultipartActive = promauto.NewGauge(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "multipart_active",
			Help:      "Active multipart uploads against object storage",
		},
	)

	// SpaceTreeQueryDuration observes the DB query for full-tree fetch (cache miss).
	SpaceTreeQueryDuration = promauto.NewHistogram(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "tree_query_duration_seconds",
			Help:      "Duration of Space tree DB query on cache miss",
			Buckets:   []float64{0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5},
		},
	)

	// SpaceDualWriteDriftTotal counts inconsistencies detected by shadow read.
	SpaceDualWriteDriftTotal = promauto.NewCounter(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "dual_write_drift_total",
			Help:      "Inconsistencies detected by shadow read between legacy and new storage paths",
		},
	)

	// SpaceBackfillProgress tracks per-batch backfill worker progress.
	SpaceBackfillProgress = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "backfill_revisions_total",
			Help:      "Space revisions migrated by the backfill worker",
		},
		[]string{"outcome"}, // ok | skip | error
	)

	// SpaceCollabActiveDocs is a gauge of live Yjs doc hubs (M2).
	SpaceCollabActiveDocs = promauto.NewGauge(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "collab_active_docs",
			Help:      "Active collaborative document hubs",
		},
	)

	// SpaceCollabActiveUsers is a gauge of currently connected collab users (M2).
	SpaceCollabActiveUsers = promauto.NewGauge(
		prometheus.GaugeOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "collab_active_users",
			Help:      "Currently connected collaboration WebSocket users",
		},
	)

	// SpaceCollabDebounceFlushTotal counts debounced ydoc-to-revision flushes (M2).
	SpaceCollabDebounceFlushTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "collab_debounce_flush_total",
			Help:      "Debounced collab snapshots persisted as new revisions",
		},
		[]string{"trigger"}, // time | size | force
	)

	// SpaceLockWaitDuration observes pessimistic subtree lock wait time.
	SpaceLockWaitDuration = promauto.NewHistogramVec(
		prometheus.HistogramOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "lock_wait_duration_seconds",
			Help:      "Wait time to acquire a pessimistic Space subtree lock",
			Buckets:   []float64{0.001, 0.005, 0.025, 0.1, 0.5, 1.0, 5.0},
		},
		[]string{"scope"}, // item | subtree
	)

	// SpaceDBSlowQueryTotal counts queries exceeding the GORM slow threshold.
	SpaceDBSlowQueryTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: spaceSubsystem,
			Name:      "db_slow_query_total",
			Help:      "Space-related DB queries crossing the slow-query threshold",
		},
		[]string{"query_name"},
	)
)
