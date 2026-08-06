package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/ratelimit"
)

type RateLimitKeyFunc func(*gin.Context) string

type RateLimiter struct {
	store   ratelimit.Store
	rps     float64
	burst   int
	scope   string
	keyFunc RateLimitKeyFunc
}

func NewRateLimiter(store ratelimit.Store, scope string, rps float64, burst int, keyFunc RateLimitKeyFunc) *RateLimiter {
	if rps <= 0 {
		rps = 1
	}
	if burst < 1 {
		burst = 1
	}
	if keyFunc == nil {
		keyFunc = func(c *gin.Context) string { return c.ClientIP() }
	}
	if store == nil {
		store = ratelimit.NewInProcessStore()
	}
	return &RateLimiter{
		store:   store,
		rps:     rps,
		burst:   burst,
		scope:   scope,
		keyFunc: keyFunc,
	}
}

func (r *RateLimiter) Middleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		key := r.keyFunc(c)
		if key == "" {
			key = c.ClientIP()
		}

		decision := r.store.Allow(c.Request.Context(), r.scope, key, r.rps, r.burst)
		if decision.FailOpen {
			metrics.HTTPRateLimitFailOpenTotal.WithLabelValues(r.scope).Inc()
		}
		if !decision.Allowed {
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
