package template

import (
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles template HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new template handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// ListCategories handles template category listing.
func (h *Handler) ListCategories(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	kind := c.Query("kind")
	categories, err := h.service.ListCategories(kind)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list template categories"})
		return
	}

	responses := make([]TemplateCategoryResponse, len(categories))
	for i, category := range categories {
		responses[i] = ToCategoryResponse(&category)
	}

	c.JSON(http.StatusOK, ListCategoriesResponse{
		Categories: responses,
		Total:      int64(len(responses)),
	})
}

// ListTemplates handles template listing.
func (h *Handler) ListTemplates(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = 30
	}
	if pageSize > 100 {
		pageSize = 100
	}

	filter := ListTemplatesFilter{
		Kind:     c.Query("kind"),
		Engine:   c.Query("engine"),
		Status:   c.Query("status"),
		Page:     page,
		PageSize: pageSize,
	}

	if rawCategoryID := c.Query("category_id"); rawCategoryID != "" {
		categoryID, err := uuid.Parse(rawCategoryID)
		if err != nil {
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid category ID"})
			return
		}
		filter.CategoryID = &categoryID
	}

	templates, total, err := h.service.ListTemplates(userID, filter)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list templates"})
		return
	}

	responses := make([]TemplateResponse, len(templates))
	for i, tpl := range templates {
		defVer, latestVer, _ := h.service.LoadTemplateSummaries(tpl.ID)
		responses[i] = ToTemplateResponse(&tpl, defVer, latestVer)
	}

	// Include per-engine counts on page 1 so the UI can render all filter tabs
	// immediately without waiting for all pages to load via infinite scroll.
	var engineCounts map[string]int64
	if page == 1 {
		engineCounts, _ = h.service.GetEngineCounts(userID, filter.Kind)
	}

	c.JSON(http.StatusOK, TemplateListResponse{
		Templates:    responses,
		Total:        total,
		Page:         page,
		PageSize:     pageSize,
		EngineCounts: engineCounts,
	})
}

// CreateTemplate handles template creation.
func (h *Handler) CreateTemplate(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	var req CreateTemplateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{
			Error:   "Invalid request body",
			Details: err.Error(),
		})
		return
	}

	template, err := h.service.CreateTemplate(userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrTemplateCategoryNotFound):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Template category not found"})
		case errors.Is(err, ErrTemplateSlugConflict):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Template slug already exists"})
		case errors.Is(err, ErrTemplateSystemVisibility):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "System template visibility is not allowed in this phase"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create template"})
		}
		return
	}

	c.JSON(http.StatusCreated, ToTemplateResponse(template, nil, nil))
}

// GetTemplate handles template retrieval.
func (h *Handler) GetTemplate(c *gin.Context) {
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

	detail, err := h.service.GetTemplate(templateID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrTemplateNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Template not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get template"})
		}
		return
	}

	c.JSON(http.StatusOK, ToTemplateResponse(detail.Template, detail.DefaultVersion, detail.LatestVersion))
}

// UpdateTemplate handles template metadata updates.
func (h *Handler) UpdateTemplate(c *gin.Context) {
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

	var req UpdateTemplateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{
			Error:   "Invalid request body",
			Details: err.Error(),
		})
		return
	}

	template, err := h.service.UpdateTemplate(templateID, userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrTemplateNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Template not found"})
		case errors.Is(err, ErrTemplateNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		case errors.Is(err, ErrTemplateCategoryNotFound):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Template category not found"})
		case errors.Is(err, ErrTemplateSystemVisibility):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "System template visibility is not allowed in this phase"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to update template"})
		}
		return
	}

	c.JSON(http.StatusOK, ToTemplateResponse(template, nil, nil))
}

// ListVersions handles template version listing.
func (h *Handler) ListVersions(c *gin.Context) {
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

	versions, err := h.service.ListVersions(templateID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrTemplateNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Template not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list template versions"})
		}
		return
	}

	responses := make([]TemplateVersionResponse, len(versions))
	for i, version := range versions {
		responses[i] = ToTemplateVersionResponse(&version)
	}

	c.JSON(http.StatusOK, TemplateVersionListResponse{
		Versions: responses,
		Total:    int64(len(responses)),
	})
}

// CreateVersion handles template version creation.
func (h *Handler) CreateVersion(c *gin.Context) {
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

	var req CreateTemplateVersionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{
			Error:   "Invalid request body",
			Details: err.Error(),
		})
		return
	}

	version, err := h.service.CreateVersion(templateID, userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrTemplateNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Template not found"})
		case errors.Is(err, ErrTemplateNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		case errors.Is(err, ErrInvalidJSONPayload):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid JSON payload in template version fields"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create template version"})
		}
		return
	}

	c.JSON(http.StatusCreated, ToTemplateVersionResponse(version))
}

// GetVersion handles retrieving one template version.
func (h *Handler) GetVersion(c *gin.Context) {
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
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid template version ID"})
		return
	}

	version, err := h.service.GetVersion(templateID, versionID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrTemplateNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Template not found"})
		case errors.Is(err, ErrTemplateVersionNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Template version not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get template version"})
		}
		return
	}

	c.JSON(http.StatusOK, ToTemplateVersionResponse(version))
}

// RegisterRoutes registers template routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	// templates → diagram-sets fusion M6 (task 202605182307): tag every
	// /templates response with Deprecation/Sunset/Link headers and warn
	// per call so operators can identify lingering callers before deletion.
	dep := middleware.Deprecation(
		time.Date(2026, 6, 18, 0, 0, 0, 0, time.UTC),
		"/diagrams",
		"templates → diagram-sets fusion (task 202605182307)",
	)

	categories := rg.Group("/template-categories")
	categories.Use(authMiddleware)
	categories.Use(dep)
	{
		categories.GET("", h.ListCategories)
	}

	templates := rg.Group("/templates")
	templates.Use(authMiddleware)
	templates.Use(dep)
	{
		templates.GET("", h.ListTemplates)
		templates.POST("", h.CreateTemplate)
		templates.GET("/:id", h.GetTemplate)
		templates.PUT("/:id", h.UpdateTemplate)
		templates.GET("/:id/versions", h.ListVersions)
		templates.POST("/:id/versions", h.CreateVersion)
		templates.GET("/:id/versions/:versionId", h.GetVersion)
	}
}
