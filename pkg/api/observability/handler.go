package observability

import (
	"net/http"
	"strconv"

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

// GetProfileCards returns profile-card task observability data.
func (h *Handler) GetProfileCards(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "50"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))
	status := c.Query("status")
	staleOnly := c.Query("stale") == "true"

	resp, err := h.service.GetProfileCards(c.Request.Context(), userID, limit, offset, status, staleOnly)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to build profile-card observability"})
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
	group.GET("/profile-cards", overviewRateLimit, h.GetProfileCards)
	group.GET("/timeseries", overviewRateLimit, h.GetTimeseries)
}
