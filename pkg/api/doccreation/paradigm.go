package doccreation

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

func (s *Service) ListParadigms(userID uuid.UUID) ([]ParadigmListItemResponse, int64, error) {
	var templates []models.DocumentTemplate
	query := s.db.Model(&models.DocumentTemplate{}).
		Where("status <> ?", models.DocumentTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm())

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if err := query.Order("visibility ASC, category ASC, name ASC").Find(&templates).Error; err != nil {
		return nil, 0, err
	}

	responses := make([]ParadigmListItemResponse, 0, len(templates))
	for i := range templates {
		response, err := s.toParadigmListItem(userID, &templates[i])
		if err != nil {
			return nil, 0, err
		}
		responses = append(responses, response)
	}
	return responses, total, nil
}

func (s *Service) GetParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	template, err := s.findVisibleParadigmTemplate(userID, templateID)
	if err != nil {
		return nil, err
	}
	versions, err := s.visibleParadigmTemplateVersions(userID, template)
	if err != nil {
		return nil, err
	}
	versionResponses := make([]ParadigmVersionResponse, 0, len(versions))
	for i := range versions {
		response, err := toParadigmVersionResponse(&versions[i])
		if err != nil {
			return nil, err
		}
		versionResponses = append(versionResponses, response)
	}
	return &ParadigmDetailResponse{
		Template: toDocumentTemplateResponse(template),
		Versions: versionResponses,
	}, nil
}

func (s *Service) ListBoundParadigmDocuments(userID, templateID uuid.UUID) ([]BoundParadigmDocumentResponse, int64, error) {
	template, err := s.findVisibleParadigmTemplate(userID, templateID)
	if err != nil {
		return nil, 0, err
	}

	var versions []models.DocumentTemplateVersion
	if err := s.db.Where("template_id = ?", template.ID).Find(&versions).Error; err != nil {
		return nil, 0, err
	}
	if len(versions) == 0 {
		return []BoundParadigmDocumentResponse{}, 0, nil
	}
	versionIDs := make([]uuid.UUID, 0, len(versions))
	for i := range versions {
		versionIDs = append(versionIDs, versions[i].ID)
	}

	baseQuery := func() *gorm.DB {
		return s.db.Table("documents AS d").
			Joins("JOIN document_template_versions AS v ON v.id = d.bound_template_version_id").
			Where("d.bound_template_version_id IN ?", versionIDs).
			Scopes(assets.Scope("d").Own(userID).Gorm())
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

	responses := make([]BoundParadigmDocumentResponse, 0, len(rows))
	for _, row := range rows {
		isOutdated := true
		if template.DefaultVersionID != nil {
			isOutdated = row.BoundTemplateVersionID != *template.DefaultVersionID
		}
		responses = append(responses, BoundParadigmDocumentResponse{
			ID:                     row.ID.String(),
			Title:                  row.Title,
			BoundTemplateVersionID: row.BoundTemplateVersionID.String(),
			VersionNo:              row.VersionNo,
			IsOutdated:             isOutdated,
		})
	}
	return responses, total, nil
}

func (s *Service) CreateParadigm(userID uuid.UUID, req CreateParadigmRequest) (*ParadigmDetailResponse, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, ErrInvalidRequest
	}
	paradigmJSON, err := prepareParadigmForWrite(req.Paradigm)
	if err != nil {
		return nil, err
	}
	schemaVersion, err := normalizeParadigmSchemaVersion(req.SchemaVersion)
	if err != nil {
		return nil, err
	}

	var templateID uuid.UUID
	err = s.db.Transaction(func(tx *gorm.DB) error {
		slug, err := s.uniqueTemplateSlugWithDB(tx, firstNonEmpty(req.Slug, name))
		if err != nil {
			return err
		}
		template := models.DocumentTemplate{
			ID:          uuid.New(),
			Slug:        slug,
			Name:        truncateString(name, 255),
			Description: strings.TrimSpace(req.Description),
			Category:    "workbench-doc",
			Tags:        normalizeTags([]string{"workbench-doc", "manual-paradigm"}),
			Visibility:  models.DocumentTemplateVisibilityPrivate,
			OwnerID:     userID,
			Status:      models.DocumentTemplateStatusActive,
		}
		if err := tx.Create(&template).Error; err != nil {
			return err
		}
		version := models.DocumentTemplateVersion{
			ID:              uuid.New(),
			TemplateID:      template.ID,
			VersionNo:       1,
			BodyMarkdown:    req.BodyMarkdown,
			SchemaVersion:   schemaVersion,
			ParadigmJSON:    paradigmJSON,
			VariablesSchema: "{}",
			DiagramSlots:    "[]",
			SampleContext:   "{}",
			Status:          models.DocumentTemplateStatusActive,
			CreatedBy:       &userID,
		}
		if err := tx.Create(&version).Error; err != nil {
			return err
		}
		if err := tx.Model(&template).Update("default_version_id", version.ID).Error; err != nil {
			return err
		}
		templateID = template.ID
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func (s *Service) CreateParadigmVersion(userID, templateID uuid.UUID, req CreateParadigmVersionRequest) (*ParadigmDetailResponse, error) {
	template, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return nil, err
	}
	paradigmJSON, err := prepareParadigmForWrite(req.Paradigm)
	if err != nil {
		return nil, err
	}
	schemaVersion, err := normalizeParadigmSchemaVersion(req.SchemaVersion)
	if err != nil {
		return nil, err
	}

	err = s.db.Transaction(func(tx *gorm.DB) error {
		var maxVersion int
		if err := tx.Model(&models.DocumentTemplateVersion{}).
			Where("template_id = ?", template.ID).
			Select("COALESCE(MAX(version_no), 0)").
			Scan(&maxVersion).Error; err != nil {
			return err
		}
		version := models.DocumentTemplateVersion{
			ID:              uuid.New(),
			TemplateID:      template.ID,
			VersionNo:       maxVersion + 1,
			BodyMarkdown:    req.BodyMarkdown,
			SchemaVersion:   schemaVersion,
			ParadigmJSON:    paradigmJSON,
			VariablesSchema: "{}",
			DiagramSlots:    "[]",
			SampleContext:   "{}",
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
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func (s *Service) SetParadigmDefaultVersion(userID, templateID, versionID uuid.UUID) (*ParadigmDetailResponse, error) {
	template, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return nil, err
	}
	var count int64
	if err := s.db.Model(&models.DocumentTemplateVersion{}).
		Where("id = ? AND template_id = ? AND status = ?", versionID, template.ID, models.DocumentTemplateStatusActive).
		Count(&count).Error; err != nil {
		return nil, err
	}
	if count == 0 {
		return nil, ErrDocumentTemplateNotFound
	}
	if err := s.db.Model(template).Update("default_version_id", versionID).Error; err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func (s *Service) PublishParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	template, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return nil, err
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		return assets.PublishPointer(tx, documentTemplatePublishConfig(), userID, template.ID)
	}); err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func (s *Service) UnpublishParadigm(userID, templateID uuid.UUID) (*ParadigmDetailResponse, error) {
	template, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return nil, err
	}
	if err := s.db.Transaction(func(tx *gorm.DB) error {
		return assets.UnpublishPointer(tx, documentTemplatePublishConfig(), userID, template.ID)
	}); err != nil {
		return nil, err
	}
	return s.GetParadigm(userID, templateID)
}

func documentTemplatePublishConfig() assets.PublishPointerConfig[models.DocumentTemplate] {
	return assets.PublishPointerConfig[models.DocumentTemplate]{
		Model:        &models.DocumentTemplate{},
		PublicValue:  models.DocumentTemplateVisibilityPublic,
		PrivateValue: models.DocumentTemplateVisibilityPrivate,
		NotFound:     ErrDocumentTemplateNotFound,
		AssetID: func(row *models.DocumentTemplate) uuid.UUID {
			return row.ID
		},
		OwnerID: func(row *models.DocumentTemplate) uuid.UUID {
			return row.OwnerID
		},
		Freeze: func(tx *gorm.DB, row *models.DocumentTemplate) (uuid.UUID, map[string]any, error) {
			if row.DefaultVersionID == nil {
				return uuid.Nil, nil, ErrDocumentTemplatePublishMissing
			}
			var count int64
			if err := tx.Model(&models.DocumentTemplateVersion{}).
				Where("id = ? AND template_id = ? AND status = ?", *row.DefaultVersionID, row.ID, models.DocumentTemplateStatusActive).
				Count(&count).Error; err != nil {
				return uuid.Nil, nil, err
			}
			if count == 0 {
				return uuid.Nil, nil, ErrDocumentTemplatePublishMissing
			}
			return *row.DefaultVersionID, nil, nil
		},
	}
}

func (s *Service) ArchiveParadigm(userID, templateID uuid.UUID) error {
	template, err := s.findMutableTemplate(s.db, userID, templateID)
	if err != nil {
		return err
	}
	return s.db.Model(template).Update("status", models.DocumentTemplateStatusArchived).Error
}

func (s *Service) findVisibleParadigmTemplate(userID, templateID uuid.UUID) (*models.DocumentTemplate, error) {
	var template models.DocumentTemplate
	err := s.db.Where("id = ? AND status <> ?", templateID, models.DocumentTemplateStatusArchived).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedOnly().Gorm()).
		First(&template).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentTemplateNotFound
		}
		return nil, err
	}
	return &template, nil
}

func (s *Service) paradigmTemplateVersions(templateID uuid.UUID) ([]models.DocumentTemplateVersion, error) {
	var versions []models.DocumentTemplateVersion
	err := s.db.Where("template_id = ?", templateID).Order("version_no DESC").Find(&versions).Error
	return versions, err
}

func (s *Service) defaultParadigmVersion(template *models.DocumentTemplate) (*models.DocumentTemplateVersion, error) {
	var version models.DocumentTemplateVersion
	if template.DefaultVersionID != nil {
		err := s.db.First(&version, "id = ? AND template_id = ? AND status = ?", *template.DefaultVersionID, template.ID, models.DocumentTemplateStatusActive).Error
		if err == nil {
			return &version, nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
	}

	err := s.db.Where("template_id = ? AND status = ?", template.ID, models.DocumentTemplateStatusActive).
		Order("version_no DESC").
		First(&version).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &version, nil
}

func documentTemplateOwnedBy(userID uuid.UUID, template *models.DocumentTemplate) bool {
	return template != nil && template.OwnerID == userID
}

func (s *Service) publishedParadigmVersion(template *models.DocumentTemplate) (*models.DocumentTemplateVersion, error) {
	if template.PublishedVersionID == nil {
		return nil, ErrDocumentTemplatePublishMissing
	}
	var version models.DocumentTemplateVersion
	err := s.db.First(&version, "id = ? AND template_id = ? AND status = ?", *template.PublishedVersionID, template.ID, models.DocumentTemplateStatusActive).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentTemplatePublishMissing
		}
		return nil, err
	}
	return &version, nil
}

func (s *Service) visibleParadigmTemplateVersions(userID uuid.UUID, template *models.DocumentTemplate) ([]models.DocumentTemplateVersion, error) {
	if documentTemplateOwnedBy(userID, template) {
		return s.paradigmTemplateVersions(template.ID)
	}
	version, err := s.publishedParadigmVersion(template)
	if err != nil {
		return nil, err
	}
	return []models.DocumentTemplateVersion{*version}, nil
}

func (s *Service) paradigmListVersion(userID uuid.UUID, template *models.DocumentTemplate) (*models.DocumentTemplateVersion, error) {
	if documentTemplateOwnedBy(userID, template) {
		return s.defaultParadigmVersion(template)
	}
	return s.publishedParadigmVersion(template)
}

func (s *Service) toParadigmListItem(userID uuid.UUID, template *models.DocumentTemplate) (ParadigmListItemResponse, error) {
	var versionCount int64
	if err := s.db.Model(&models.DocumentTemplateVersion{}).
		Where("template_id = ? AND status = ?", template.ID, models.DocumentTemplateStatusActive).
		Count(&versionCount).Error; err != nil {
		return ParadigmListItemResponse{}, err
	}

	boundCount, err := s.countBoundParadigmDocuments(userID, template.ID)
	if err != nil {
		return ParadigmListItemResponse{}, err
	}

	defaultVersion, err := s.paradigmListVersion(userID, template)
	if err != nil {
		return ParadigmListItemResponse{}, err
	}
	var defaultVersionResponse *ParadigmVersionResponse
	if defaultVersion != nil {
		response, err := toParadigmVersionResponse(defaultVersion)
		if err != nil {
			return ParadigmListItemResponse{}, err
		}
		defaultVersionResponse = &response
	}

	return ParadigmListItemResponse{
		ID:                  template.ID.String(),
		Slug:                template.Slug,
		Name:                template.Name,
		Description:         template.Description,
		Category:            template.Category,
		Visibility:          template.Visibility,
		OwnerID:             uuidString(&template.OwnerID),
		DefaultVersionID:    uuidString(template.DefaultVersionID),
		PublishedVersionID:  uuidString(template.PublishedVersionID),
		Status:              template.Status,
		DefaultVersion:      defaultVersionResponse,
		VersionsCount:       versionCount,
		BoundDocumentsCount: boundCount,
		CreatedAt:           formatTime(template.CreatedAt),
		UpdatedAt:           formatTime(template.UpdatedAt),
	}, nil
}

func (s *Service) countBoundParadigmDocuments(userID, templateID uuid.UUID) (int64, error) {
	var total int64
	err := s.db.Table("documents AS d").
		Joins("JOIN document_template_versions AS v ON v.id = d.bound_template_version_id").
		Where("v.template_id = ?", templateID).
		Scopes(assets.Scope("d").Own(userID).Gorm()).
		Count(&total).Error
	return total, err
}

func toParadigmVersionResponse(version *models.DocumentTemplateVersion) (ParadigmVersionResponse, error) {
	normalized, err := paradigm.Normalize(version.SchemaVersion, version.ParadigmJSON, version.BodyMarkdown)
	if err != nil {
		return ParadigmVersionResponse{}, err
	}
	return ParadigmVersionResponse{
		ID:            version.ID.String(),
		TemplateID:    version.TemplateID.String(),
		VersionNo:     version.VersionNo,
		BodyMarkdown:  version.BodyMarkdown,
		SchemaVersion: version.SchemaVersion,
		Paradigm:      normalized,
		Status:        version.Status,
		CreatedBy:     uuidString(version.CreatedBy),
		CreatedAt:     formatTime(version.CreatedAt),
		UpdatedAt:     formatTime(version.UpdatedAt),
	}, nil
}

func prepareParadigmForWrite(raw json.RawMessage) (string, error) {
	if !hasParadigm(raw) {
		return "{}", nil
	}
	doc, err := paradigm.Normalize(paradigm.SchemaVersionParadigmDoc, string(raw), "")
	if err != nil {
		return "", fmt.Errorf("%w: %v", ErrInvalidRequest, err)
	}
	if err := paradigm.Validate(doc); err != nil {
		return "", fmt.Errorf("%w: %v", ErrInvalidRequest, err)
	}
	normalized, err := json.Marshal(doc)
	if err != nil {
		return "", err
	}
	return string(normalized), nil
}

func normalizeParadigmSchemaVersion(schemaVersion int) (int, error) {
	if schemaVersion == 0 {
		return paradigm.SchemaVersionParadigmDoc, nil
	}
	if schemaVersion != paradigm.SchemaVersionParadigmDoc {
		return 0, ErrInvalidRequest
	}
	return schemaVersion, nil
}

func hasParadigm(raw json.RawMessage) bool {
	trimmed := strings.TrimSpace(string(raw))
	return trimmed != "" && trimmed != "null"
}
