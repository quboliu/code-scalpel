package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// Cache Metrics
var (
	// CacheHits counts cache hits by logical cache layer.
	CacheHits = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "cache",
			Name:      "hits_total",
			Help:      "Total cache hits by layer",
		},
		[]string{"layer"},
	)

	// CacheMisses counts cache misses by logical cache layer.
	CacheMisses = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "cache",
			Name:      "misses_total",
			Help:      "Total cache misses by layer",
		},
		[]string{"layer"},
	)

	// CacheErrors counts cache operation errors.
	CacheErrors = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "cache",
			Name:      "errors_total",
			Help:      "Total cache operation errors",
		},
		[]string{"op"},
	)

	// CacheSingleflightWait counts shared singleflight responses.
	CacheSingleflightWait = promauto.NewCounter(
		prometheus.CounterOpts{
			Namespace: namespace,
			Subsystem: "cache",
			Name:      "singleflight_wait_total",
			Help:      "Total cache singleflight wait events",
		},
	)
)
