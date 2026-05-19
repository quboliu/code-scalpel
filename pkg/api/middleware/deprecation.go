package middleware

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

// Deprecation returns a gin middleware that sets RFC 8594 Deprecation +
// Sunset response headers, plus a Link header pointing to the successor route.
// Each call also emits one slog.Warn per request so operators can grep the
// remaining callers before physically removing the deprecated endpoint.
//
// `sunset` is formatted as an IMF-fixdate (HTTP-date, RFC 7231 §7.1.1.1) as
// required by RFC 8594 §3. The slog field stays in RFC 3339 for easier
// grep-friendly log searches.
//
// Use from a handler's RegisterRoutes:
//
//	sunset := time.Date(2026, 6, 18, 0, 0, 0, 0, time.UTC)
//	templates := rg.Group("/templates")
//	templates.Use(authMiddleware)
//	templates.Use(middleware.Deprecation(
//	    sunset,
//	    "/diagrams",
//	    "templates → diagram-sets fusion (task 202605182307)",
//	))
//
// templates → diagram-sets fusion M6 (task 202605182307).
// Hotfix: Sunset format → HTTP-date (task 202605190202).
func Deprecation(sunset time.Time, successorPath, reason string) gin.HandlerFunc {
	successorLink := "<" + successorPath + ">; rel=\"successor-version\""
	sunsetHTTP := sunset.UTC().Format(http.TimeFormat)
	sunsetISO := sunset.UTC().Format(time.RFC3339)
	return func(c *gin.Context) {
		c.Writer.Header().Set("Deprecation", "true")
		c.Writer.Header().Set("Sunset", sunsetHTTP)
		c.Writer.Header().Set("Link", successorLink)

		slog.Warn("deprecated endpoint called",
			"path", c.Request.URL.Path,
			"method", c.Request.Method,
			"successor", successorPath,
			"sunset", sunsetISO,
			"reason", reason,
		)
		c.Next()
	}
}
