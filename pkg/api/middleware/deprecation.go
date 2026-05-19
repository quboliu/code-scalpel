package middleware

import (
	"log/slog"

	"github.com/gin-gonic/gin"
)

// Deprecation returns a gin middleware that sets RFC 8594 Deprecation +
// Sunset response headers, plus a Link header pointing to the successor route.
// Each call also emits one slog.Warn per request so operators can grep the
// remaining callers before physically removing the deprecated endpoint.
//
// Use from a handler's RegisterRoutes:
//
//	templates := rg.Group("/templates")
//	templates.Use(authMiddleware)
//	templates.Use(middleware.Deprecation(
//	    "2026-06-18",
//	    "/diagrams",
//	    "templates → diagram-sets fusion (task 202605182307)",
//	))
//
// templates → diagram-sets fusion M6 (task 202605182307).
func Deprecation(sunsetDate, successorPath, reason string) gin.HandlerFunc {
	successorLink := "<" + successorPath + ">; rel=\"successor-version\""
	return func(c *gin.Context) {
		c.Writer.Header().Set("Deprecation", "true")
		c.Writer.Header().Set("Sunset", sunsetDate)
		c.Writer.Header().Set("Link", successorLink)

		slog.Warn("deprecated endpoint called",
			"path", c.Request.URL.Path,
			"method", c.Request.Method,
			"successor", successorPath,
			"sunset", sunsetDate,
			"reason", reason,
		)
		c.Next()
	}
}
