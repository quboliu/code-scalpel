package observability

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler serves observability endpoints.
type Handler struct {
	service *Service
}

// NewHandler creates a new observability handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// GetOverview returns an aggregated observability snapshot (legacy endpoint).
func (h *Handler) GetOverview(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	resp, err := h.service.GetOverview(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to build observability snapshot"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetSummary returns a lightweight summary for the overview tab.
func (h *Handler) GetSummary(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	resp, err := h.service.GetSummary(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to build summary"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// GetAgent returns agent session observability data.
func (h *Handler) GetAgent(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	resp, err := h.service.GetAgent(c.Request.Context(), userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to build agent observability"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// RegisterRoutes registers observability routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc, overviewRateLimit gin.HandlerFunc) {
	group := rg.Group("/observability")
	group.Use(authMiddleware)
	group.GET("/overview", overviewRateLimit, h.GetOverview)
	group.GET("/summary", overviewRateLimit, h.GetSummary)
	group.GET("/agent", overviewRateLimit, h.GetAgent)
}
