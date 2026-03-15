// Package workspace provides codeset-template workspace management.
package workspace

import (
	"errors"
	"mime/multipart"
	"path/filepath"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	ErrAlreadyBound     = errors.New("template already bound to this codeset")
	ErrBindingNotFound  = errors.New("binding not found")
	ErrProjectNotFound  = errors.New("project not found")
	ErrTemplateNotFound = errors.New("template not found")
	ErrUnsupportedFile  = errors.New("unsupported file type")
)

type Service struct {
	db *gorm.DB
}

func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// ListBindings returns all template bindings for a codeset.
func (s *Service) ListBindings(projectID, userID uuid.UUID) ([]models.CodesetTemplate, error) {
	var bindings []models.CodesetTemplate
	err := s.db.
		Preload("Template").
		Preload("Version").
		Where("project_id = ? AND user_id = ?", projectID, userID).
		Order("created_at DESC").
		Find(&bindings).Error
	return bindings, err
}

// BindTemplate adds a template to a codeset workspace.
func (s *Service) BindTemplate(projectID, templateID, userID uuid.UUID) (*models.CodesetTemplate, error) {
	// Verify project exists
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		return nil, ErrProjectNotFound
	}

	// Verify template exists
	var tmpl models.Template
	if err := s.db.First(&tmpl, "id = ?", templateID).Error; err != nil {
		return nil, ErrTemplateNotFound
	}

	// Check duplicate
	var existing models.CodesetTemplate
	err := s.db.Where("project_id = ? AND template_id = ? AND user_id = ?", projectID, templateID, userID).First(&existing).Error
	if err == nil {
		return nil, ErrAlreadyBound
	}

	// Find default version
	var defaultVersion models.TemplateVersion
	var versionID *uuid.UUID
	if err := s.db.Where("template_id = ? AND is_default = ?", templateID, true).First(&defaultVersion).Error; err == nil {
		versionID = &defaultVersion.ID
	}

	binding := models.CodesetTemplate{
		ProjectID:  projectID,
		TemplateID: templateID,
		VersionID:  versionID,
		UserID:     userID,
	}
	if err := s.db.Create(&binding).Error; err != nil {
		return nil, err
	}

	// Reload with relations
	s.db.Preload("Template").Preload("Version").First(&binding, "id = ?", binding.ID)
	return &binding, nil
}

// UnbindTemplate removes a template from a codeset workspace.
func (s *Service) UnbindTemplate(bindingID, userID uuid.UUID) error {
	result := s.db.Where("id = ? AND user_id = ?", bindingID, userID).Delete(&models.CodesetTemplate{})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrBindingNotFound
	}
	return nil
}

// UploadTemplate creates a private template from an uploaded file.
// Auto-detects engine from file extension.
func (s *Service) UploadTemplate(file multipart.File, filename string, userID uuid.UUID) (*models.Template, error) {
	ext := strings.ToLower(filepath.Ext(filename))
	engine := detectEngine(ext)
	if engine == "" {
		return nil, ErrUnsupportedFile
	}

	// Read file content
	buf := make([]byte, 64*1024)
	n, _ := file.Read(buf)
	body := string(buf[:n])

	name := strings.TrimSuffix(filepath.Base(filename), ext)
	slug := "user-" + uuid.New().String()[:8] + "-" + slugify(name)

	tmpl := models.Template{
		Kind:       "diagram",
		Engine:     engine,
		OwnerID:    &userID,
		Name:       name,
		Slug:       slug,
		Summary:    "Uploaded from " + filename,
		Tags:       `["uploaded"]`,
		Status:     "active",
		Visibility: "private",
	}
	if err := s.db.Create(&tmpl).Error; err != nil {
		return nil, err
	}

	version := models.TemplateVersion{
		TemplateID:   tmpl.ID,
		VersionNo:    1,
		Title:        "Initial upload",
		TemplateBody: body,
		IsDefault:    true,
		CreatedBy:    &userID,
	}
	if err := s.db.Create(&version).Error; err != nil {
		return nil, err
	}
	s.db.Model(&tmpl).Update("latest_version_no", 1)

	return &tmpl, nil
}

func detectEngine(ext string) string {
	switch ext {
	case ".mmd", ".mermaid":
		return "mermaid"
	case ".dot", ".gv":
		return "graphviz"
	case ".d2":
		return "d2"
	case ".puml", ".plantuml":
		return "plantuml"
	default:
		return ""
	}
}

func slugify(text string) string {
	s := strings.ToLower(strings.TrimSpace(text))
	s = strings.Map(func(r rune) rune {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '-' {
			return r
		}
		if r == ' ' || r == '_' {
			return '-'
		}
		return -1
	}, s)
	return s
}
