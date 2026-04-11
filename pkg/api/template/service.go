package template

import (
	"encoding/json"
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	ErrTemplateNotFound         = errors.New("template not found")
	ErrTemplateVersionNotFound  = errors.New("template version not found")
	ErrTemplateCategoryNotFound = errors.New("template category not found")
	ErrTemplateNotAuthorized    = errors.New("not authorized to access this template")
	ErrTemplateSlugConflict     = errors.New("template slug already exists")
	ErrTemplateSystemVisibility = errors.New("system template visibility is not allowed in this phase")
	ErrInvalidJSONPayload       = errors.New("invalid JSON payload")
)

// ListTemplatesFilter contains supported template list filters.
type ListTemplatesFilter struct {
	Kind       string
	Engine     string
	CategoryID *uuid.UUID
	Status     string
	Page       int
	PageSize   int
}

// TemplateDetail contains a template and its version summaries.
type TemplateDetail struct {
	Template       *models.Template
	DefaultVersion *models.TemplateVersion
	LatestVersion  *models.TemplateVersion
}

// Service handles template business logic.
type Service struct {
	db *gorm.DB
}

// NewService creates a new template service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// ListCategories lists template categories, optionally filtered by kind.
func (s *Service) ListCategories(kind string) ([]models.TemplateCategory, error) {
	var categories []models.TemplateCategory

	query := s.db.Model(&models.TemplateCategory{})
	if kind != "" {
		query = query.Where("kind = ?", kind)
	}

	if err := query.Order("kind ASC, sort_order ASC, name ASC").Find(&categories).Error; err != nil {
		return nil, err
	}

	return categories, nil
}

// ListTemplates lists templates visible to the current user.
func (s *Service) ListTemplates(userID uuid.UUID, filter ListTemplatesFilter) ([]models.Template, int64, error) {
	var templates []models.Template
	var total int64

	query := s.visibleTemplatesQuery(userID).Preload("Category")
	if filter.Kind != "" {
		query = query.Where("kind = ?", filter.Kind)
	}
	if filter.Engine != "" {
		query = query.Where("engine = ?", filter.Engine)
	}
	if filter.CategoryID != nil {
		query = query.Where("category_id = ?", *filter.CategoryID)
	}
	if filter.Status != "" {
		query = query.Where("status = ?", filter.Status)
	}

	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	offset := (filter.Page - 1) * filter.PageSize
	if err := query.Order("updated_at DESC").Offset(offset).Limit(filter.PageSize).Find(&templates).Error; err != nil {
		return nil, 0, err
	}

	return templates, total, nil
}

// CreateTemplate creates a new template owned by the current user.
func (s *Service) CreateTemplate(userID uuid.UUID, req CreateTemplateRequest) (*models.Template, error) {
	if req.Visibility == "system" {
		return nil, ErrTemplateSystemVisibility
	}

	if exists, err := s.slugExists(req.Slug); err != nil {
		return nil, err
	} else if exists {
		return nil, ErrTemplateSlugConflict
	}

	categoryID, err := s.validateCategoryID(req.CategoryID)
	if err != nil {
		return nil, err
	}

	template := models.Template{
		Kind:       req.Kind,
		Engine:     req.Engine,
		CategoryID: categoryID,
		OwnerID:    &userID,
		Name:       req.Name,
		Slug:       strings.TrimSpace(req.Slug),
		Summary:    req.Summary,
		Tags:       mustMarshalStringArray(req.Tags),
		Status:     defaultString(req.Status, "draft"),
		Visibility: req.Visibility,
	}

	if err := s.db.Create(&template).Error; err != nil {
		return nil, err
	}

	if err := s.db.Preload("Category").First(&template, "id = ?", template.ID).Error; err != nil {
		return nil, err
	}

	return &template, nil
}

// GetTemplate returns a visible template with default/latest version summaries.
func (s *Service) GetTemplate(templateID, userID uuid.UUID) (*TemplateDetail, error) {
	template, err := s.findVisibleTemplate(templateID, userID)
	if err != nil {
		return nil, err
	}

	defaultVersion, latestVersion, err := s.LoadTemplateSummaries(template.ID)
	if err != nil {
		return nil, err
	}

	return &TemplateDetail{
		Template:       template,
		DefaultVersion: defaultVersion,
		LatestVersion:  latestVersion,
	}, nil
}

// UpdateTemplate updates mutable metadata on a user-owned template.
func (s *Service) UpdateTemplate(templateID, userID uuid.UUID, req UpdateTemplateRequest) (*models.Template, error) {
	template, err := s.findOwnedTemplate(templateID, userID)
	if err != nil {
		return nil, err
	}

	updates := map[string]interface{}{}

	if req.CategoryID != nil {
		categoryID, err := s.validateCategoryID(req.CategoryID)
		if err != nil {
			return nil, err
		}
		updates["category_id"] = categoryID
	}
	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Summary != nil {
		updates["summary"] = *req.Summary
	}
	if req.Tags != nil {
		updates["tags"] = mustMarshalStringArray(*req.Tags)
	}
	if req.Status != nil {
		updates["status"] = *req.Status
	}
	if req.Visibility != nil {
		if *req.Visibility == "system" {
			return nil, ErrTemplateSystemVisibility
		}
		updates["visibility"] = *req.Visibility
	}

	if len(updates) > 0 {
		if err := s.db.Model(template).Updates(updates).Error; err != nil {
			return nil, err
		}
	}

	if err := s.db.Preload("Category").First(template, "id = ?", template.ID).Error; err != nil {
		return nil, err
	}

	return template, nil
}

// ListVersions lists versions for a visible template.
func (s *Service) ListVersions(templateID, userID uuid.UUID) ([]models.TemplateVersion, error) {
	template, err := s.findVisibleTemplate(templateID, userID)
	if err != nil {
		return nil, err
	}

	var versions []models.TemplateVersion
	if err := s.db.Where("template_id = ?", template.ID).Order("version_no DESC").Find(&versions).Error; err != nil {
		return nil, err
	}

	return versions, nil
}

// CreateVersion creates a new immutable version for a user-owned template.
func (s *Service) CreateVersion(templateID, userID uuid.UUID, req CreateTemplateVersionRequest) (*models.TemplateVersion, error) {
	template, err := s.findOwnedTemplate(templateID, userID)
	if err != nil {
		return nil, err
	}

	contentSchema, err := normalizeJSON(req.ContentSchema, "{}")
	if err != nil {
		return nil, err
	}
	themeConfig, err := normalizeJSON(req.ThemeConfig, "{}")
	if err != nil {
		return nil, err
	}
	validationRules, err := normalizeJSON(req.ValidationRules, "{}")
	if err != nil {
		return nil, err
	}
	var contentJSON *string
	if len(req.ContentJSON) > 0 {
		normalized, err := normalizeJSON(req.ContentJSON, "")
		if err != nil {
			return nil, err
		}
		if normalized != "" {
			contentJSON = &normalized
		}
	}

	var created models.TemplateVersion
	err = s.db.Transaction(func(tx *gorm.DB) error {
		var maxVersionNo int
		if err := tx.Model(&models.TemplateVersion{}).
			Where("template_id = ?", template.ID).
			Select("COALESCE(MAX(version_no), 0)").
			Scan(&maxVersionNo).Error; err != nil {
			return err
		}

		nextVersionNo := maxVersionNo + 1
		isDefault := req.IsDefault || nextVersionNo == 1

		if isDefault {
			// Keep one default version per template so the studio can resolve a stable default.
			if err := tx.Model(&models.TemplateVersion{}).
				Where("template_id = ?", template.ID).
				Update("is_default", false).Error; err != nil {
				return err
			}
		}

		version := models.TemplateVersion{
			TemplateID:        template.ID,
			VersionNo:         nextVersionNo,
			Title:             req.Title,
			SystemPrompt:      req.SystemPrompt,
			InstructionPrompt: req.InstructionPrompt,
			ContentSchema:     contentSchema,
			TemplateBody:      req.TemplateBody,
			ContentJSON:       contentJSON,
			ThemeConfig:       themeConfig,
			ValidationRules:   validationRules,
			IsDefault:         isDefault,
			CreatedBy:         &userID,
		}

		if err := tx.Create(&version).Error; err != nil {
			return err
		}

		if err := tx.Model(&models.Template{}).
			Where("id = ?", template.ID).
			Update("latest_version_no", nextVersionNo).Error; err != nil {
			return err
		}

		created = version
		return nil
	})
	if err != nil {
		return nil, err
	}

	return &created, nil
}

// GetVersion returns a specific version for a visible template.
func (s *Service) GetVersion(templateID, versionID, userID uuid.UUID) (*models.TemplateVersion, error) {
	template, err := s.findVisibleTemplate(templateID, userID)
	if err != nil {
		return nil, err
	}

	var version models.TemplateVersion
	if err := s.db.First(&version, "id = ? AND template_id = ?", versionID, template.ID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTemplateVersionNotFound
		}
		return nil, err
	}

	return &version, nil
}

// GetEngineCounts returns the number of visible templates per engine for the
// given user. An optional kind filter restricts the count to a specific kind.
func (s *Service) GetEngineCounts(userID uuid.UUID, kind string) (map[string]int64, error) {
	type row struct {
		Engine string
		Count  int64
	}

	var rows []row
	q := s.visibleTemplatesQuery(userID)
	if kind != "" {
		q = q.Where("kind = ?", kind)
	}

	if err := q.Select("engine, COUNT(*) AS count").Group("engine").Scan(&rows).Error; err != nil {
		return nil, err
	}

	counts := make(map[string]int64, len(rows))
	for _, r := range rows {
		counts[r.Engine] = r.Count
	}
	return counts, nil
}

func (s *Service) slugExists(slug string) (bool, error) {
	var count int64
	if err := s.db.Model(&models.Template{}).Where("slug = ?", strings.TrimSpace(slug)).Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

func (s *Service) validateCategoryID(raw *string) (*uuid.UUID, error) {
	if raw == nil {
		return nil, nil
	}

	trimmed := strings.TrimSpace(*raw)
	if trimmed == "" {
		return nil, nil
	}

	categoryID, err := uuid.Parse(trimmed)
	if err != nil {
		return nil, ErrTemplateCategoryNotFound
	}

	var count int64
	if err := s.db.Model(&models.TemplateCategory{}).Where("id = ?", categoryID).Count(&count).Error; err != nil {
		return nil, err
	}
	if count == 0 {
		return nil, ErrTemplateCategoryNotFound
	}

	return &categoryID, nil
}

func (s *Service) visibleTemplatesQuery(userID uuid.UUID) *gorm.DB {
	return s.db.Model(&models.Template{}).
		Where("visibility IN ? OR owner_id = ?", []string{"system", "public"}, userID)
}

func (s *Service) findVisibleTemplate(templateID, userID uuid.UUID) (*models.Template, error) {
	var template models.Template
	if err := s.visibleTemplatesQuery(userID).Preload("Category").First(&template, "id = ?", templateID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTemplateNotFound
		}
		return nil, err
	}
	return &template, nil
}

func (s *Service) findOwnedTemplate(templateID, userID uuid.UUID) (*models.Template, error) {
	var template models.Template
	if err := s.db.Preload("Category").First(&template, "id = ?", templateID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTemplateNotFound
		}
		return nil, err
	}
	if template.OwnerID == nil || *template.OwnerID != userID {
		return nil, ErrTemplateNotAuthorized
	}
	return &template, nil
}

// LoadTemplateSummaries returns the default and latest version for a template.
func (s *Service) LoadTemplateSummaries(templateID uuid.UUID) (*models.TemplateVersion, *models.TemplateVersion, error) {
	var defaultVersion models.TemplateVersion
	var latestVersion models.TemplateVersion

	var defaultPtr *models.TemplateVersion
	if err := s.db.Where("template_id = ? AND is_default = ?", templateID, true).
		Order("version_no DESC").
		First(&defaultVersion).Error; err == nil {
		defaultPtr = &defaultVersion
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil, err
	}

	var latestPtr *models.TemplateVersion
	if err := s.db.Where("template_id = ?", templateID).
		Order("version_no DESC").
		First(&latestVersion).Error; err == nil {
		latestPtr = &latestVersion
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil, err
	}

	return defaultPtr, latestPtr, nil
}

func mustMarshalStringArray(values []string) string {
	if len(values) == 0 {
		return "[]"
	}

	payload, err := json.Marshal(values)
	if err != nil {
		return "[]"
	}
	return string(payload)
}

func normalizeJSON(raw json.RawMessage, fallback string) (string, error) {
	if len(raw) == 0 {
		return fallback, nil
	}

	var decoded any
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return "", ErrInvalidJSONPayload
	}

	normalized, err := json.Marshal(decoded)
	if err != nil {
		return "", ErrInvalidJSONPayload
	}

	return string(normalized), nil
}

func defaultString(value, fallback string) string {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return fallback
	}
	return trimmed
}
