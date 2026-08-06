package upload

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles upload HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new upload handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// GetUploadURL handles getting a presigned upload URL.
// @Summary Get upload URL
// @Description Get a presigned URL for uploading source code
// @Tags upload
// @Produce json
// @Security BearerAuth
// @Param id path string true "Project ID"
// @Success 200 {object} UploadURLResponse
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Router /api/v1/projects/{id}/upload-url [post]
func (h *Handler) GetUploadURL(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	resp, err := h.service.GetUploadURL(c.Request.Context(), projectID, userID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		slog.Error("Failed to generate upload URL", "error", err)
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to generate upload URL"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// ConfirmUpload handles confirming that an upload completed.
// @Summary Confirm upload
// @Description Confirm that a file upload completed successfully
// @Tags upload
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param id path string true "Project ID"
// @Param request body UploadCompleteRequest true "Upload confirmation"
// @Success 200 {object} UploadCompleteResponse
// @Failure 400 {object} ErrorResponse
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Router /api/v1/projects/{id}/upload-complete [post]
func (h *Handler) ConfirmUpload(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}

	var req UploadCompleteRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{
			Error:   "Invalid request body",
			Details: err.Error(),
		})
		return
	}

	resp, err := h.service.ConfirmUpload(c.Request.Context(), projectID, userID, req.ObjectKey)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
			return
		}
		if errors.Is(err, ErrNotAuthorized) {
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
			return
		}
		if errors.Is(err, ErrObjectNotFound) {
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Uploaded file not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to confirm upload"})
		return
	}

	c.JSON(http.StatusOK, resp)
}

// RegisterRoutes registers upload routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	projects := rg.Group("/projects")
	projects.Use(authMiddleware)
	{
		projects.POST("/:id/upload-url", h.GetUploadURL)
		projects.POST("/:id/upload-complete", h.ConfirmUpload)
		// 浏览器实际可用的同源转发上传（presigned 直传的 host 浏览器不可达，见 source_archive.go）。
		projects.POST("/:id/source-archive", h.UploadSourceArchive)
	}
}
