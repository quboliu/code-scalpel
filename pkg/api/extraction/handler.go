package extraction

import (
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles extraction HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new extraction handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// Create handles POST /templates/:id/versions/:versionId/extract
func (h *Handler) Create(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	templateID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid template ID"})
		return
	}

	versionID, err := uuid.Parse(c.Param("versionId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid version ID"})
		return
	}

	var req CreateExtractionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body"})
		return
	}

	extraction, err := h.service.Create(templateID, versionID, userID,
		req.ExtractionType, req.ModelProvider, req.ModelName)
	if err != nil {
		if errors.Is(err, ErrVersionNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Template version not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create extraction"})
		return
	}

	c.JSON(http.StatusCreated, toExtractionResponse(extraction))
}

// Get handles GET /extractions/:id
func (h *Handler) Get(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid extraction ID"})
		return
	}

	extraction, err := h.service.Get(id)
	if err != nil {
		if errors.Is(err, ErrExtractionNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Extraction not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get extraction"})
		return
	}

	c.JSON(http.StatusOK, toExtractionResponse(extraction))
}

// Update handles PUT /extractions/:id
func (h *Handler) Update(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid extraction ID"})
		return
	}

	var req UpdateExtractionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body"})
		return
	}

	extraction, err := h.service.UpdateEdited(id, req.EditedContent)
	if err != nil {
		if errors.Is(err, ErrExtractionNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Extraction not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to update extraction"})
		return
	}

	c.JSON(http.StatusOK, toExtractionResponse(extraction))
}

// List handles GET /templates/:id/extractions
func (h *Handler) List(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	templateID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid template ID"})
		return
	}

	extractionType := c.Query("type")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	extractions, total, err := h.service.List(templateID, extractionType, page, pageSize)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list extractions"})
		return
	}

	responses := make([]ExtractionResponse, len(extractions))
	for i, e := range extractions {
		responses[i] = toExtractionResponse(&e)
	}

	c.JSON(http.StatusOK, ExtractionListResponse{
		Extractions: responses,
		Total:       total,
	})
}

// RegisterRoutes registers extraction routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	// templates → diagram-sets fusion M6 (task 202605182307)
	dep := middleware.Deprecation(
		time.Date(2026, 6, 18, 0, 0, 0, 0, time.UTC),
		"/diagrams",
		"templates → diagram-sets fusion (task 202605182307)",
	)
	ext := rg.Group("")
	ext.Use(authMiddleware)
	ext.Use(dep)
	{
		ext.POST("/templates/:id/versions/:versionId/extract", h.Create)
		ext.GET("/extractions/:id", h.Get)
		ext.PUT("/extractions/:id", h.Update)
		ext.GET("/templates/:id/extractions", h.List)
	}
}
