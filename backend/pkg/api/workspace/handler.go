package workspace

import (
	"github.com/gin-gonic/gin"
)

// Handler exposes codeset workspace diagram-set binding endpoints.
type Handler struct {
	service *Service
}

// NewHandler constructs a workspace Handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes registers the codeset workspace diagram-set binding routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	ws := rg.Group("/projects/:id/workspace")
	ws.Use(authMiddleware)

	ws.GET("/diagram-sets", h.ListDiagramSetBindingsHandler)
	ws.POST("/diagram-sets", h.BindDiagramSetHandler)
	ws.DELETE("/diagram-sets/:bindingId", h.UnbindDiagramSetHandler)
}
