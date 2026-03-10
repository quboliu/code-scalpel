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

// GetOverview returns an aggregated observability snapshot.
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

// RegisterRoutes registers observability routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc, overviewRateLimit gin.HandlerFunc) {
	group := rg.Group("/observability")
	group.Use(authMiddleware)
	group.GET("/overview", overviewRateLimit, h.GetOverview)
}
