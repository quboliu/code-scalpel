package middleware

import (
	"math"
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

type RateLimitKeyFunc func(*gin.Context) string

type rateLimiterEntry struct {
	tokens     float64
	lastSeenAt time.Time
	lastRefill time.Time
}

type RateLimiter struct {
	mu              sync.Mutex
	entries         map[string]*rateLimiterEntry
	rps             float64
	burst           int
	scope           string
	keyFunc         RateLimitKeyFunc
	cleanupInterval time.Duration
	entryTTL        time.Duration
	lastCleanupAt   time.Time
}

func NewRateLimiter(scope string, rps float64, burst int, keyFunc RateLimitKeyFunc) *RateLimiter {
	if rps <= 0 {
		rps = 1
	}
	if burst < 1 {
		burst = 1
	}
	if keyFunc == nil {
		keyFunc = func(c *gin.Context) string { return c.ClientIP() }
	}
	return &RateLimiter{
		entries:         make(map[string]*rateLimiterEntry),
		rps:             rps,
		burst:           burst,
		scope:           scope,
		keyFunc:         keyFunc,
		cleanupInterval: 5 * time.Minute,
		entryTTL:        15 * time.Minute,
	}
}

func (r *RateLimiter) Middleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		key := r.keyFunc(c)
		if key == "" {
			key = c.ClientIP()
		}

		if !r.allow(key) {
			metrics.HTTPRateLimitedTotal.WithLabelValues(r.scope).Inc()
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error": "Rate limit exceeded",
			})
			return
		}

		c.Next()
	}
}

func RateLimitByIP(c *gin.Context) string {
	return c.ClientIP()
}

func RateLimitByUserOrIP(c *gin.Context) string {
	if userID, ok := GetUserID(c); ok {
		return userID.String()
	}
	return c.ClientIP()
}

func (r *RateLimiter) allow(key string) bool {
	now := time.Now()

	r.mu.Lock()
	defer r.mu.Unlock()

	if now.Sub(r.lastCleanupAt) >= r.cleanupInterval {
		for k, entry := range r.entries {
			if now.Sub(entry.lastSeenAt) > r.entryTTL {
				delete(r.entries, k)
			}
		}
		r.lastCleanupAt = now
	}

	entry, ok := r.entries[key]
	if !ok {
		entry = &rateLimiterEntry{
			tokens:     float64(r.burst),
			lastRefill: now,
		}
		r.entries[key] = entry
	}

	elapsed := now.Sub(entry.lastRefill).Seconds()
	if elapsed > 0 {
		entry.tokens = math.Min(float64(r.burst), entry.tokens+elapsed*r.rps)
		entry.lastRefill = now
	}
	entry.lastSeenAt = now
	if entry.tokens < 1 {
		return false
	}
	entry.tokens -= 1
	return true
}
