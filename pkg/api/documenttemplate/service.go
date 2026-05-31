package documenttemplate

import (
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

var (
	ErrNotFound       = errors.New("document template not found")
	ErrForbidden      = errors.New("document template forbidden")
	ErrInvalid        = errors.New("invalid document template request")
	ErrSystemReadOnly = errors.New("system document template is read-only")
)

type Service struct {
	db *gorm.DB
}

func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

func (s *Service) List(userID uuid.UUID) ([]models.DocumentTemplate, int64, error) {
	var templates []models.DocumentTemplate
	query := s.db.Where("status <> ?", models.DocumentTemplateStatusArchived).
		Where("visibility = ? OR owner_id = ?", models.DocumentTemplateVisibilitySystem, userID)
	var total int64
	if err := query.Model(&models.DocumentTemplate{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if err := query.Order("visibility ASC, category ASC, name ASC").Find(&templates).Error; err != nil {
		return nil, 0, err
	}
	return templates, total, nil
}

func (s *Service) Get(userID, templateID uuid.UUID) (*models.DocumentTemplate, []models.DocumentTemplateVersion, error) {
	template, err := s.findVisibleTemplate(userID, templateID)
	if err != nil {
		return nil, nil, err
	}
	versions, err := s.templateVersions(template.ID)
	return template, versions, err
}

func (s *Service) Create(userID uuid.UUID, req CreateTemplateRequest) (*models.DocumentTemplate, []models.DocumentTemplateVersion, error) {
	name := strings.TrimSpace(req.Name)
	body := strings.TrimSpace(req.BodyMarkdown)
	schemaVersion, paradigmJSON, err := prepareParadigmForWrite(req.Paradigm, req.SchemaVersion, body)
	if err != nil {
		return nil, nil, err
	}
	if name == "" {
		return nil, nil, ErrInvalid
	}
	var template models.DocumentTemplate
	var version models.DocumentTemplateVersion
	err = s.db.Transaction(func(tx *gorm.DB) error {
		slug := slugify(firstNonEmpty(req.Slug, name))
		uniqueSlug, err := uniqueSlugWithDB(tx, slug)
		if err != nil {
			return err
		}
		template = models.DocumentTemplate{
			ID:          uuid.New(),
			Slug:        uniqueSlug,
			Name:        truncate(name, 255),
			Description: strings.TrimSpace(req.Description),
			Category:    firstNonEmpty(strings.TrimSpace(req.Category), "workbench-doc"),
			Tags:        marshalJSON(cleanTags(req.Tags), "[]"),
			Visibility:  models.DocumentTemplateVisibilityPrivate,
			OwnerID:     &userID,
			Status:      models.DocumentTemplateStatusActive,
		}
		if err := tx.Create(&template).Error; err != nil {
			return err
		}
		version = models.DocumentTemplateVersion{
			ID:              uuid.New(),
			TemplateID:      template.ID,
			VersionNo:       1,
			BodyMarkdown:    body,
			SchemaVersion:   schemaVersion,
			ParadigmJSON:    paradigmJSON,
			VariablesSchema: rawOrDefaultString(req.VariablesSchema, "{}"),
			DiagramSlots:    rawOrDefaultString(req.DiagramSlots, "[]"),
			SampleContext:   rawOrDefaultString(req.SampleContext, "{}"),
			Status:          models.DocumentTemplateStatusActive,
			CreatedBy:       &userID,
		}
		if err := tx.Create(&version).Error; err != nil {
			return err
		}
		template.DefaultVersionID = &version.ID
		return tx.Model(&template).Update("default_version_id", version.ID).Error
	})
	if err != nil {
		return nil, nil, err
	}
	return &template, []models.DocumentTemplateVersion{version}, nil
}

func (s *Service) Update(userID, templateID uuid.UUID, req UpdateTemplateRequest) (*models.DocumentTemplate, []models.DocumentTemplateVersion, error) {
	template, err := s.findMutableTemplate(userID, templateID)
	if err != nil {
		return nil, nil, err
	}
	updates := map[string]any{}
	if req.Name != nil {
		name := strings.TrimSpace(*req.Name)
		if name == "" {
			return nil, nil, ErrInvalid
		}
		updates["name"] = truncate(name, 255)
	}
	if req.Description != nil {
		updates["description"] = strings.TrimSpace(*req.Description)
	}
	if req.Category != nil {
		updates["category"] = strings.TrimSpace(*req.Category)
	}
	if req.Tags != nil {
		updates["tags"] = marshalJSON(cleanTags(req.Tags), "[]")
	}
	if len(updates) > 0 {
		if err := s.db.Model(template).Updates(updates).Error; err != nil {
			return nil, nil, err
		}
	}
	return s.Get(userID, templateID)
}

func (s *Service) CreateVersion(userID, templateID uuid.UUID, req CreateVersionRequest) (*models.DocumentTemplate, []models.DocumentTemplateVersion, error) {
	template, err := s.findMutableTemplate(userID, templateID)
	if err != nil {
		return nil, nil, err
	}
	body := strings.TrimSpace(req.BodyMarkdown)
	schemaVersion, paradigmJSON, err := prepareParadigmForWrite(req.Paradigm, req.SchemaVersion, body)
	if err != nil {
		return nil, nil, err
	}
	err = s.db.Transaction(func(tx *gorm.DB) error {
		var maxVersion int
		if err := tx.Model(&models.DocumentTemplateVersion{}).Where("template_id = ?", template.ID).Select("COALESCE(MAX(version_no), 0)").Scan(&maxVersion).Error; err != nil {
			return err
		}
		version := models.DocumentTemplateVersion{
			ID:              uuid.New(),
			TemplateID:      template.ID,
			VersionNo:       maxVersion + 1,
			BodyMarkdown:    body,
			SchemaVersion:   schemaVersion,
			ParadigmJSON:    paradigmJSON,
			VariablesSchema: rawOrDefaultString(req.VariablesSchema, "{}"),
			DiagramSlots:    rawOrDefaultString(req.DiagramSlots, "[]"),
			SampleContext:   rawOrDefaultString(req.SampleContext, "{}"),
			Status:          models.DocumentTemplateStatusActive,
			CreatedBy:       &userID,
		}
		if err := tx.Create(&version).Error; err != nil {
			return err
		}
		if req.SetDefault {
			return tx.Model(template).Update("default_version_id", version.ID).Error
		}
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return s.Get(userID, templateID)
}

func (s *Service) SetDefaultVersion(userID, templateID, versionID uuid.UUID) (*models.DocumentTemplate, []models.DocumentTemplateVersion, error) {
	template, err := s.findMutableTemplate(userID, templateID)
	if err != nil {
		return nil, nil, err
	}
	var count int64
	if err := s.db.Model(&models.DocumentTemplateVersion{}).Where("id = ? AND template_id = ? AND status = ?", versionID, template.ID, models.DocumentTemplateStatusActive).Count(&count).Error; err != nil {
		return nil, nil, err
	}
	if count == 0 {
		return nil, nil, ErrNotFound
	}
	if err := s.db.Model(template).Update("default_version_id", versionID).Error; err != nil {
		return nil, nil, err
	}
	return s.Get(userID, templateID)
}

func (s *Service) Archive(userID, templateID uuid.UUID) error {
	template, err := s.findMutableTemplate(userID, templateID)
	if err != nil {
		return err
	}
	return s.db.Model(template).Update("status", models.DocumentTemplateStatusArchived).Error
}

func (s *Service) ListBoundDocuments(userID, templateID uuid.UUID) ([]BoundDocumentResponse, int64, error) {
	template, err := s.findVisibleTemplate(userID, templateID)
	if err != nil {
		return nil, 0, err
	}

	var versions []models.DocumentTemplateVersion
	if err := s.db.Where("template_id = ?", template.ID).Find(&versions).Error; err != nil {
		return nil, 0, err
	}
	if len(versions) == 0 {
		return []BoundDocumentResponse{}, 0, nil
	}
	versionIDs := make([]uuid.UUID, 0, len(versions))
	for _, version := range versions {
		versionIDs = append(versionIDs, version.ID)
	}

	baseQuery := func() *gorm.DB {
		return s.db.Table("documents AS d").
			Joins("JOIN document_template_versions AS v ON v.id = d.bound_template_version_id").
			Joins("JOIN document_collections AS c ON c.id = d.collection_id").
			Where("d.bound_template_version_id IN ?", versionIDs).
			Where("d.created_by = ? AND c.owner_id = ?", userID, userID)
	}

	var total int64
	if err := baseQuery().Count(&total).Error; err != nil {
		return nil, 0, err
	}

	type row struct {
		ID                     uuid.UUID
		Title                  string
		BoundTemplateVersionID uuid.UUID
		VersionNo              int
	}
	var rows []row
	if err := baseQuery().
		Select("d.id, d.title, d.bound_template_version_id, v.version_no").
		Order("d.title ASC, d.id ASC").
		Scan(&rows).Error; err != nil {
		return nil, 0, err
	}

	responses := make([]BoundDocumentResponse, 0, len(rows))
	for _, row := range rows {
		isOutdated := true
		if template.DefaultVersionID != nil {
			isOutdated = row.BoundTemplateVersionID != *template.DefaultVersionID
		}
		responses = append(responses, BoundDocumentResponse{
			ID:                     row.ID.String(),
			Title:                  row.Title,
			BoundTemplateVersionID: row.BoundTemplateVersionID.String(),
			VersionNo:              row.VersionNo,
			IsOutdated:             isOutdated,
		})
	}
	return responses, total, nil
}

func (s *Service) findVisibleTemplate(userID, templateID uuid.UUID) (*models.DocumentTemplate, error) {
	var template models.DocumentTemplate
	err := s.db.Where("id = ? AND status <> ?", templateID, models.DocumentTemplateStatusArchived).
		Where("visibility = ? OR owner_id = ?", models.DocumentTemplateVisibilitySystem, userID).
		First(&template).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &template, nil
}

func (s *Service) findMutableTemplate(userID, templateID uuid.UUID) (*models.DocumentTemplate, error) {
	template, err := s.findVisibleTemplate(userID, templateID)
	if err != nil {
		return nil, err
	}
	if template.Visibility == models.DocumentTemplateVisibilitySystem {
		return nil, ErrSystemReadOnly
	}
	if template.OwnerID == nil || *template.OwnerID != userID {
		return nil, ErrForbidden
	}
	return template, nil
}

func (s *Service) templateVersions(templateID uuid.UUID) ([]models.DocumentTemplateVersion, error) {
	var versions []models.DocumentTemplateVersion
	err := s.db.Where("template_id = ?", templateID).Order("version_no DESC").Find(&versions).Error
	return versions, err
}

var slugPattern = regexp.MustCompile(`[^a-z0-9]+`)

func slugify(value string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	value = slugPattern.ReplaceAllString(value, "-")
	value = strings.Trim(value, "-")
	if value == "" {
		return "document-template"
	}
	if len(value) > 120 {
		value = strings.Trim(value[:120], "-")
	}
	return value
}

func uniqueSlugWithDB(db *gorm.DB, base string) (string, error) {
	for i := 0; i < 100; i++ {
		candidate := base
		if i > 0 {
			candidate = fmt.Sprintf("%s-%d", base, i+1)
		}
		var count int64
		if err := db.Model(&models.DocumentTemplate{}).Where("slug = ?", candidate).Count(&count).Error; err != nil {
			return "", err
		}
		if count == 0 {
			return candidate, nil
		}
	}
	return "", ErrInvalid
}

func toTemplateResponse(template *models.DocumentTemplate, versions []models.DocumentTemplateVersion) (TemplateResponse, error) {
	versionResponses := make([]VersionResponse, len(versions))
	for i := range versions {
		versionResponse, err := toVersionResponse(&versions[i])
		if err != nil {
			return TemplateResponse{}, err
		}
		versionResponses[i] = versionResponse
	}
	return TemplateResponse{
		ID:               template.ID.String(),
		Slug:             template.Slug,
		Name:             template.Name,
		Description:      template.Description,
		Category:         template.Category,
		Tags:             json.RawMessage(firstNonEmpty(template.Tags, "[]")),
		Visibility:       template.Visibility,
		OwnerID:          uuidString(template.OwnerID),
		DefaultVersionID: uuidString(template.DefaultVersionID),
		Status:           template.Status,
		Versions:         versionResponses,
		CreatedAt:        formatTime(template.CreatedAt),
		UpdatedAt:        formatTime(template.UpdatedAt),
	}, nil
}

func toVersionResponse(version *models.DocumentTemplateVersion) (VersionResponse, error) {
	normalized, err := paradigm.Normalize(version.SchemaVersion, version.ParadigmJSON, version.BodyMarkdown)
	if err != nil {
		return VersionResponse{}, err
	}
	paradigmRaw, err := json.Marshal(normalized)
	if err != nil {
		return VersionResponse{}, err
	}
	return VersionResponse{
		ID:              version.ID.String(),
		TemplateID:      version.TemplateID.String(),
		VersionNo:       version.VersionNo,
		BodyMarkdown:    version.BodyMarkdown,
		Paradigm:        json.RawMessage(paradigmRaw),
		SchemaVersion:   version.SchemaVersion,
		VariablesSchema: json.RawMessage(firstNonEmpty(version.VariablesSchema, "{}")),
		DiagramSlots:    json.RawMessage(firstNonEmpty(version.DiagramSlots, "[]")),
		SampleContext:   json.RawMessage(firstNonEmpty(version.SampleContext, "{}")),
		Status:          version.Status,
		CreatedBy:       uuidString(version.CreatedBy),
		CreatedAt:       formatTime(version.CreatedAt),
		UpdatedAt:       formatTime(version.UpdatedAt),
	}, nil
}

func prepareParadigmForWrite(raw json.RawMessage, requestedSchemaVersion *int, bodyMarkdown string) (int, string, error) {
	if hasParadigm(raw) {
		if requestedSchemaVersion != nil && *requestedSchemaVersion != paradigm.SchemaVersionParadigmDoc {
			return 0, "", fmt.Errorf("%w: schema_version must be %d when paradigm is provided", ErrInvalid, paradigm.SchemaVersionParadigmDoc)
		}
		doc, err := paradigm.Normalize(paradigm.SchemaVersionParadigmDoc, string(raw), "")
		if err != nil {
			return 0, "", fmt.Errorf("%w: %v", ErrInvalid, err)
		}
		if err := paradigm.Validate(doc); err != nil {
			return 0, "", fmt.Errorf("%w: %v", ErrInvalid, err)
		}
		normalized, err := json.Marshal(doc)
		if err != nil {
			return 0, "", err
		}
		return paradigm.SchemaVersionParadigmDoc, string(normalized), nil
	}

	if requestedSchemaVersion != nil && *requestedSchemaVersion != paradigm.SchemaVersionLegacyMarkdown {
		return 0, "", fmt.Errorf("%w: schema_version must be %d when paradigm is omitted", ErrInvalid, paradigm.SchemaVersionLegacyMarkdown)
	}
	if strings.TrimSpace(bodyMarkdown) == "" {
		return 0, "", ErrInvalid
	}
	return paradigm.SchemaVersionLegacyMarkdown, "{}", nil
}

func hasParadigm(raw json.RawMessage) bool {
	trimmed := strings.TrimSpace(string(raw))
	return trimmed != "" && trimmed != "null"
}

func rawOrDefaultString(raw json.RawMessage, fallback string) string {
	if len(raw) == 0 {
		return fallback
	}
	return string(raw)
}

func marshalJSON(value any, fallback string) string {
	out, err := json.Marshal(value)
	if err != nil {
		return fallback
	}
	return string(out)
}

func cleanTags(tags []string) []string {
	seen := map[string]bool{}
	out := []string{}
	for _, tag := range tags {
		tag = strings.TrimSpace(tag)
		if tag == "" || seen[tag] {
			continue
		}
		seen[tag] = true
		out = append(out, tag)
	}
	return out
}

func truncate(value string, max int) string {
	if len(value) <= max {
		return value
	}
	return value[:max]
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return value
		}
	}
	return ""
}

func uuidString(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	value := id.String()
	return &value
}

func formatTime(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}
