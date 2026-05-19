package workspace

import (
	"errors"
	"net/http"
	"time"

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

// ListBindings returns all templates bound to a codeset for the current user.
func (h *Handler) ListBindings(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid project ID"})
		return
	}

	bindings, err := h.service.ListBindings(projectID, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to list bindings"})
		return
	}

	items := make([]gin.H, 0, len(bindings))
	for _, b := range bindings {
		item := gin.H{
			"id":          b.ID.String(),
			"project_id":  b.ProjectID.String(),
			"template_id": b.TemplateID.String(),
			"created_at":  b.CreatedAt.Format("2006-01-02T15:04:05Z"),
		}
		if b.Template != nil {
			item["template"] = gin.H{
				"id":     b.Template.ID.String(),
				"name":   b.Template.Name,
				"engine": b.Template.Engine,
				"slug":   b.Template.Slug,
			}
		}
		if b.VersionID != nil {
			item["version_id"] = b.VersionID.String()
		}
		items = append(items, item)
	}

	c.JSON(http.StatusOK, gin.H{"bindings": items, "total": len(items)})
}

// BindTemplate adds a template to a codeset workspace.
func (h *Handler) BindTemplate(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid project ID"})
		return
	}

	var req struct {
		TemplateID string `json:"template_id" binding:"required,uuid"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	templateID, _ := uuid.Parse(req.TemplateID)
	binding, err := h.service.BindTemplate(projectID, templateID, userID)
	if err != nil {
		if errors.Is(err, ErrAlreadyBound) {
			c.JSON(http.StatusConflict, gin.H{"error": "Template already in workspace"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"id":          binding.ID.String(),
		"template_id": binding.TemplateID.String(),
		"project_id":  binding.ProjectID.String(),
	})
}

// UnbindTemplate removes a template from a codeset workspace.
func (h *Handler) UnbindTemplate(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	bindingID, err := uuid.Parse(c.Param("bindingId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid binding ID"})
		return
	}

	if err := h.service.UnbindTemplate(bindingID, userID); err != nil {
		if errors.Is(err, ErrBindingNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Binding not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "removed"})
}

// UploadTemplate handles file upload and creates a private template.
func (h *Handler) UploadTemplate(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	file, header, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded"})
		return
	}
	defer file.Close()

	tmpl, err := h.service.UploadTemplate(file, header.Filename, userID)
	if err != nil {
		if errors.Is(err, ErrUnsupportedFile) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Unsupported file type. Use .mmd, .dot, .d2, or .puml"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"id":     tmpl.ID.String(),
		"name":   tmpl.Name,
		"engine": tmpl.Engine,
		"slug":   tmpl.Slug,
	})
}

// RegisterRoutes registers workspace API routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	ws := rg.Group("/projects/:id/workspace")
	ws.Use(authMiddleware)

	// templates → diagram-sets fusion M6 (task 202605182307): deprecate the
	// /templates binding endpoints but NOT the sibling /diagram-sets ones.
	// 4 endpoints below get tagged; the new diagram-set binding endpoints
	// remain header-clean.
	dep := middleware.Deprecation(
		time.Date(2026, 6, 18, 0, 0, 0, 0, time.UTC),
		"/projects/:id/workspace/diagram-sets",
		"templates → diagram-sets fusion (task 202605182307)",
	)
	{
		ws.GET("/templates", dep, h.ListBindings)
		ws.POST("/templates", dep, h.BindTemplate)
		ws.DELETE("/templates/:bindingId", dep, h.UnbindTemplate)
		ws.POST("/upload-template", dep, h.UploadTemplate)

		// templates → diagram-sets fusion M2 (task 202605182307):
		// new diagram-set binding endpoints, sibling to /templates ones.
		ws.GET("/diagram-sets", h.ListDiagramSetBindingsHandler)
		ws.POST("/diagram-sets", h.BindDiagramSetHandler)
		ws.DELETE("/diagram-sets/:bindingId", h.UnbindDiagramSetHandler)
	}
}
