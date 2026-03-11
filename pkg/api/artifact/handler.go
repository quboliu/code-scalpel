package artifact

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles artifact HTTP routes.
type Handler struct {
	service *Service
}

// NewHandler creates a new artifact handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// ListArtifacts handles project-scoped artifact listing.
func (h *Handler) ListArtifacts(c *gin.Context) {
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

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	artifacts, total, err := h.service.ListArtifacts(projectID, userID, ListArtifactsFilter{
		Page:     page,
		PageSize: pageSize,
	})
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactProjectNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list artifacts"})
		}
		return
	}

	responses := make([]ArtifactResponse, len(artifacts))
	for i, artifact := range artifacts {
		responses[i] = ToArtifactResponse(&artifact)
	}

	c.JSON(http.StatusOK, ArtifactListResponse{
		Artifacts: responses,
		Total:     total,
		Page:      page,
		PageSize:  pageSize,
	})
}

// GetArtifact handles artifact detail retrieval.
func (h *Handler) GetArtifact(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	artifact, err := h.service.GetArtifact(artifactID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get artifact"})
		}
		return
	}

	c.JSON(http.StatusOK, ToArtifactResponse(artifact))
}

// GetArtifactContent handles artifact content retrieval.
func (h *Handler) GetArtifactContent(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	artifactID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid artifact ID"})
		return
	}

	artifact, err := h.service.GetArtifact(artifactID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrArtifactNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Artifact not found"})
		case errors.Is(err, ErrArtifactNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get artifact content"})
		}
		return
	}

	storage := "inline"
	if artifact.ObjectKey != "" && artifact.InlineContent == "" {
		storage = "s3"
	}

	c.JSON(http.StatusOK, ArtifactContentResponse{
		ArtifactID:    artifact.ID.String(),
		Storage:       storage,
		InlineContent: artifact.InlineContent,
		ObjectKey:     artifact.ObjectKey,
	})
}

// RegisterRoutes registers artifact routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	artifacts := rg.Group("/artifacts")
	artifacts.Use(authMiddleware)
	{
		artifacts.GET("/:id", h.GetArtifact)
		artifacts.GET("/:id/content", h.GetArtifactContent)
	}

	projects := rg.Group("/projects")
	projects.Use(authMiddleware)
	{
		projects.GET("/:id/artifacts", h.ListArtifacts)
	}
}
