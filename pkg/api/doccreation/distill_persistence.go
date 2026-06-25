package doccreation

import (
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

type distilledParadigmPersistenceResult struct {
	Template        models.DocumentTemplate
	Version         models.DocumentTemplateVersion
	CreatedTemplate bool
}

func (s *Service) persistDistilledParadigm(
	userID uuid.UUID,
	req DistillParadigmRequest,
	docs []*models.Document,
	sourceIDs []uuid.UUID,
	targetTemplateID *uuid.UUID,
	candidate *paradigmCandidateResult,
	paradigmJSON string,
) (*distilledParadigmPersistenceResult, error) {
	sampleContext := mustMarshalMap(map[string]any{
		"source":              "distill",
		"source_document_ids": uuidStrings(sourceIDs),
		"goal":                strings.TrimSpace(req.Goal),
		"model":               candidate.Model,
		"distilled_at_marker": time.Now().UTC().Format(time.RFC3339),
	})

	result := &distilledParadigmPersistenceResult{
		CreatedTemplate: targetTemplateID == nil,
	}
	err := s.db.Transaction(func(tx *gorm.DB) error {
		if targetTemplateID != nil {
			found, err := s.findMutableTemplate(tx, userID, *targetTemplateID)
			if err != nil {
				return err
			}
			result.Template = *found
			var maxVersion int
			if err := tx.Model(&models.DocumentTemplateVersion{}).
				Where("template_id = ?", result.Template.ID).
				Select("COALESCE(MAX(version_no), 0)").
				Scan(&maxVersion).Error; err != nil {
				return err
			}
			result.Version = distillTemplateVersion(result.Template.ID, maxVersion+1, candidate.Markdown, paradigmJSON, paradigm.SchemaVersionParadigmDoc, sampleContext, userID)
			return tx.Create(&result.Version).Error
		}

		templateID := uuid.New()
		versionID := uuid.New()
		name := distillTemplateName(req, docs)
		slug, err := s.uniqueTemplateSlugWithDB(tx, firstNonEmpty(name, "distilled-writing-paradigm"))
		if err != nil {
			return err
		}
		result.Template = models.DocumentTemplate{
			ID:          templateID,
			Slug:        slug,
			Name:        truncateString(name, 255),
			Description: strings.TrimSpace(req.Goal),
			Category:    "workbench-doc",
			Tags:        normalizeTags([]string{"workbench-doc", "distilled-paradigm"}),
			Visibility:  models.DocumentTemplateVisibilityPrivate,
			OwnerID:     userID,
			Status:      models.DocumentTemplateStatusActive,
		}
		if err := tx.Create(&result.Template).Error; err != nil {
			return err
		}
		result.Version = distillTemplateVersion(templateID, 1, candidate.Markdown, paradigmJSON, paradigm.SchemaVersionParadigmDoc, sampleContext, userID)
		result.Version.ID = versionID
		if err := tx.Create(&result.Version).Error; err != nil {
			return err
		}
		if err := tx.Model(&result.Template).Update("default_version_id", result.Version.ID).Error; err != nil {
			return err
		}
		result.Template.DefaultVersionID = &result.Version.ID
		return nil
	})
	if err != nil {
		return nil, err
	}
	return result, nil
}

func distillTemplateVersion(templateID uuid.UUID, versionNo int, bodyMarkdown, paradigmJSON string, schemaVersion int, sampleContext string, userID uuid.UUID) models.DocumentTemplateVersion {
	return models.DocumentTemplateVersion{
		ID:              uuid.New(),
		TemplateID:      templateID,
		VersionNo:       versionNo,
		BodyMarkdown:    bodyMarkdown,
		SchemaVersion:   schemaVersion,
		ParadigmJSON:    paradigmJSON,
		VariablesSchema: "{}",
		DiagramSlots:    "[]",
		SampleContext:   sampleContext,
		Status:          models.DocumentTemplateStatusActive,
		CreatedBy:       &userID,
	}
}

func (s *Service) findMutableTemplate(db *gorm.DB, userID, templateID uuid.UUID) (*models.DocumentTemplate, error) {
	var template models.DocumentTemplate
	err := db.Where("id = ? AND status = ?", templateID, models.DocumentTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).Gorm()).
		First(&template).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentTemplateNotFound
		}
		return nil, err
	}
	// owner-only mutate（system/平台资产 owner_id=NULL 恒不可改）。原先的
	// visibility==system 检查与 owner==nil 重复，统一走 assets.CanMutate。
	if !assets.CanMutate(userID, template.OwnerID) {
		return nil, ErrForbidden
	}
	return &template, nil
}

func distillTemplateName(req DistillParadigmRequest, docs []*models.Document) string {
	name := strings.TrimSpace(req.Name)
	if name != "" {
		return name
	}
	goal := strings.TrimSpace(req.Goal)
	if goal != "" {
		return "写作范式：" + truncateString(strings.ReplaceAll(goal, "\n", " "), 80)
	}
	if len(docs) == 1 && strings.TrimSpace(docs[0].Title) != "" {
		return "写作范式：" + truncateString(docs[0].Title, 80)
	}
	return "蒸馏写作范式"
}

func uuidStrings(ids []uuid.UUID) []string {
	out := make([]string, 0, len(ids))
	for _, id := range ids {
		out = append(out, id.String())
	}
	return out
}
