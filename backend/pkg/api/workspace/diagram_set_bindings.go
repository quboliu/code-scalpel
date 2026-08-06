package workspace

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Diagram-set binding errors (templates → diagram-sets fusion, task 202605182307).
var (
	ErrDiagramSetNotFound  = errors.New("diagram set not found")
	ErrDiagramAlreadyBound = errors.New("diagram already bound to this codeset")
)

// ListDiagramSetBindings returns every diagram-set bound to a codeset
// workspace for the current user. Preloads DiagramSet + Version.
func (s *Service) ListDiagramSetBindings(projectID, userID uuid.UUID) ([]models.CodesetDiagramSet, error) {
	return s.repo.ListBindings(context.Background(), projectID, userID)
}

// BindDiagramSet attaches a DiagramSet to a codeset workspace. Auto-selects
// the diagram's default version (or nil if none). Returns ErrDiagramAlreadyBound
// when the (project_id, diagram_set_id) pair already exists.
func (s *Service) BindDiagramSet(projectID, diagramSetID, userID uuid.UUID) (*models.CodesetDiagramSet, error) {
	ctx := context.Background()

	if _, err := s.repo.FindProjectByID(ctx, projectID); err != nil {
		return nil, ErrProjectNotFound
	}

	if _, err := s.repo.FindDiagramSetByID(ctx, diagramSetID); err != nil {
		return nil, ErrDiagramSetNotFound
	}

	_, err := s.repo.FindBinding(ctx, projectID, diagramSetID, userID)
	if err == nil {
		return nil, ErrDiagramAlreadyBound
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	var versionID *uuid.UUID
	defaultVersion, err := s.repo.FindDefaultVersion(ctx, diagramSetID)
	switch {
	case err == nil:
		versionID = &defaultVersion.ID
	case errors.Is(err, gorm.ErrRecordNotFound):
		// no default version yet — bind without version_id (legal)
	default:
		// DB connection / table error — don't silently swallow (task 202605190202 P1-5)
		return nil, err
	}

	binding := models.CodesetDiagramSet{
		ProjectID:    projectID,
		DiagramSetID: diagramSetID,
		VersionID:    versionID,
		UserID:       userID,
	}
	if err := s.repo.CreateBinding(ctx, &binding); err != nil {
		return nil, err
	}

	s.repo.LoadBindingWithRelations(ctx, &binding)
	return &binding, nil
}

// UnbindDiagramSet deletes one diagram-set binding (scoped to the calling user).
func (s *Service) UnbindDiagramSet(bindingID, userID uuid.UUID) error {
	rowsAffected, err := s.repo.DeleteBinding(context.Background(), bindingID, userID)
	if err != nil {
		return err
	}
	if rowsAffected == 0 {
		return ErrBindingNotFound
	}
	return nil
}

// ----- handler shims -----

// ListDiagramSetBindingsHandler GET /projects/:id/workspace/diagram-sets
func (h *Handler) ListDiagramSetBindingsHandler(c *gin.Context) {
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
	bindings, err := h.service.ListDiagramSetBindings(projectID, userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to list bindings"})
		return
	}
	items := make([]gin.H, 0, len(bindings))
	for i := range bindings {
		b := bindings[i]
		item := gin.H{
			"id":             b.ID.String(),
			"project_id":     b.ProjectID.String(),
			"diagram_set_id": b.DiagramSetID.String(),
			"created_at":     b.CreatedAt.Format("2006-01-02T15:04:05Z"),
		}
		if b.DiagramSet != nil {
			item["diagram_set"] = gin.H{
				"id":          b.DiagramSet.ID.String(),
				"name":        b.DiagramSet.Name,
				"engine":      b.DiagramSet.Engine,
				"source_kind": string(b.DiagramSet.SourceKind),
			}
		}
		if b.VersionID != nil {
			item["version_id"] = b.VersionID.String()
		}
		items = append(items, item)
	}
	c.JSON(http.StatusOK, gin.H{"bindings": items, "total": len(items)})
}

// BindDiagramSetHandler POST /projects/:id/workspace/diagram-sets
func (h *Handler) BindDiagramSetHandler(c *gin.Context) {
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
	var body struct {
		DiagramSetID string `json:"diagram_set_id" binding:"required,uuid"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	dsID, _ := uuid.Parse(body.DiagramSetID)
	binding, err := h.service.BindDiagramSet(projectID, dsID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrProjectNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Project not found"})
		case errors.Is(err, ErrDiagramSetNotFound):
			c.JSON(http.StatusNotFound, gin.H{"error": "Diagram set not found"})
		case errors.Is(err, ErrDiagramAlreadyBound):
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
		default:
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to bind diagram set"})
		}
		return
	}
	c.JSON(http.StatusCreated, gin.H{
		"id":             binding.ID.String(),
		"project_id":     binding.ProjectID.String(),
		"diagram_set_id": binding.DiagramSetID.String(),
	})
}

// UnbindDiagramSetHandler DELETE /projects/:id/workspace/diagram-sets/:bindingId
func (h *Handler) UnbindDiagramSetHandler(c *gin.Context) {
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
	if err := h.service.UnbindDiagramSet(bindingID, userID); err != nil {
		if errors.Is(err, ErrBindingNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "Binding not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to unbind"})
		return
	}
	c.JSON(http.StatusNoContent, nil)
}
