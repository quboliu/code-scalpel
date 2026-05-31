package documenttemplate

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

type Handler struct {
	service *Service
}

func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	group := rg.Group("/document-templates")
	group.Use(authMiddleware)
	{
		group.GET("", h.List)
		group.POST("", h.Create)
		group.GET("/:id", h.Get)
		group.GET("/:id/documents", h.ListBoundDocuments)
		group.PATCH("/:id", h.Update)
		group.POST("/:id/versions", h.CreateVersion)
		group.POST("/:id/default-version", h.SetDefaultVersion)
		group.POST("/:id/archive", h.Archive)
	}
}

func (h *Handler) List(c *gin.Context) {
	userID, ok := userID(c)
	if !ok {
		return
	}
	templates, total, err := h.service.List(userID)
	if err != nil {
		writeError(c, err)
		return
	}
	responses := make([]TemplateResponse, len(templates))
	for i := range templates {
		versions, err := h.service.templateVersions(templates[i].ID)
		if err != nil {
			writeError(c, err)
			return
		}
		response, err := toTemplateResponse(&templates[i], versions)
		if err != nil {
			writeError(c, err)
			return
		}
		responses[i] = response
	}
	c.JSON(http.StatusOK, ListResponse{Templates: responses, Total: total})
}

func (h *Handler) Get(c *gin.Context) {
	userID, ok := userID(c)
	if !ok {
		return
	}
	id, ok := idParam(c, "id")
	if !ok {
		return
	}
	template, versions, err := h.service.Get(userID, id)
	if err != nil {
		writeError(c, err)
		return
	}
	response, err := toTemplateResponse(template, versions)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, response)
}

func (h *Handler) ListBoundDocuments(c *gin.Context) {
	userID, ok := userID(c)
	if !ok {
		return
	}
	id, ok := idParam(c, "id")
	if !ok {
		return
	}
	documents, total, err := h.service.ListBoundDocuments(userID, id)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, BoundDocumentsResponse{Documents: documents, Total: total})
}

func (h *Handler) Create(c *gin.Context) {
	userID, ok := userID(c)
	if !ok {
		return
	}
	var req CreateTemplateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	template, versions, err := h.service.Create(userID, req)
	if err != nil {
		writeError(c, err)
		return
	}
	response, err := toTemplateResponse(template, versions)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusCreated, response)
}

func (h *Handler) Update(c *gin.Context) {
	userID, ok := userID(c)
	if !ok {
		return
	}
	id, ok := idParam(c, "id")
	if !ok {
		return
	}
	var req UpdateTemplateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	template, versions, err := h.service.Update(userID, id, req)
	if err != nil {
		writeError(c, err)
		return
	}
	response, err := toTemplateResponse(template, versions)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, response)
}

func (h *Handler) CreateVersion(c *gin.Context) {
	userID, ok := userID(c)
	if !ok {
		return
	}
	id, ok := idParam(c, "id")
	if !ok {
		return
	}
	var req CreateVersionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	template, versions, err := h.service.CreateVersion(userID, id, req)
	if err != nil {
		writeError(c, err)
		return
	}
	response, err := toTemplateResponse(template, versions)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusCreated, response)
}

func (h *Handler) SetDefaultVersion(c *gin.Context) {
	userID, ok := userID(c)
	if !ok {
		return
	}
	id, ok := idParam(c, "id")
	if !ok {
		return
	}
	var req SetDefaultVersionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	versionID, err := uuid.Parse(req.VersionID)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid version ID", Details: err.Error()})
		return
	}
	template, versions, err := h.service.SetDefaultVersion(userID, id, versionID)
	if err != nil {
		writeError(c, err)
		return
	}
	response, err := toTemplateResponse(template, versions)
	if err != nil {
		writeError(c, err)
		return
	}
	c.JSON(http.StatusOK, response)
}

func (h *Handler) Archive(c *gin.Context) {
	userID, ok := userID(c)
	if !ok {
		return
	}
	id, ok := idParam(c, "id")
	if !ok {
		return
	}
	if err := h.service.Archive(userID, id); err != nil {
		writeError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func userID(c *gin.Context) (uuid.UUID, bool) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return uuid.Nil, false
	}
	return userID, true
}

func idParam(c *gin.Context, name string) (uuid.UUID, bool) {
	id, err := uuid.Parse(c.Param(name))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid ID", Details: err.Error()})
		return uuid.Nil, false
	}
	return id, true
}

func writeError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrInvalid):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request", Details: err.Error()})
	case errors.Is(err, ErrForbidden), errors.Is(err, ErrSystemReadOnly):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Forbidden", Details: err.Error()})
	case errors.Is(err, ErrNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document template not found"})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Document template error", Details: err.Error()})
	}
}
