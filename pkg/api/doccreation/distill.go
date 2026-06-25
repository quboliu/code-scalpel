package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

const (
	docParadigmDistillNotice = "未改任何源文章绑定，需后续显式绑定。"
)

type DistillParadigmResult struct {
	Template          models.DocumentTemplate
	Version           models.DocumentTemplateVersion
	Paradigm          paradigm.ParadigmDoc
	CandidateMarkdown string
	CreatedTemplate   bool
	Notice            string
}

type paradigmCandidateResult struct {
	Markdown string
	Paradigm *paradigm.ParadigmDoc
	Raw      string
	Model    string
}

func (s *Service) DistillParadigm(ctx context.Context, userID uuid.UUID, req DistillParadigmRequest) (*DistillParadigmResult, error) {
	sourceIDs, docs, err := s.distillSourceDocuments(userID, req.SourceDocumentIDs)
	if err != nil {
		return nil, err
	}
	targetTemplateID, err := parseOptionalUUID(req.TargetTemplateID)
	if err != nil {
		return nil, ErrInvalidRequest
	}
	if targetTemplateID != nil {
		if _, err := s.findMutableTemplate(s.db, userID, *targetTemplateID); err != nil {
			return nil, err
		}
	}
	candidate, err := s.distillParadigmCandidateFromDocuments(ctx, req, docs)
	if err != nil {
		return nil, err
	}
	paradigmJSON := "{}"
	resultParadigm := emptyParadigmDoc()
	if candidate.Paradigm != nil {
		normalizedJSON, err := json.Marshal(candidate.Paradigm)
		if err != nil {
			return nil, err
		}
		paradigmJSON = string(normalizedJSON)
		resultParadigm = *candidate.Paradigm
	}

	sourceIDStrings := uuidStrings(sourceIDs)
	sampleContext := mustMarshalMap(map[string]any{
		"source":              "distill",
		"source_document_ids": sourceIDStrings,
		"goal":                strings.TrimSpace(req.Goal),
		"model":               candidate.Model,
		"distilled_at_marker": time.Now().UTC().Format(time.RFC3339),
	})

	var template models.DocumentTemplate
	var version models.DocumentTemplateVersion
	createdTemplate := targetTemplateID == nil
	err = s.db.Transaction(func(tx *gorm.DB) error {
		if targetTemplateID != nil {
			found, err := s.findMutableTemplate(tx, userID, *targetTemplateID)
			if err != nil {
				return err
			}
			template = *found
			var maxVersion int
			if err := tx.Model(&models.DocumentTemplateVersion{}).
				Where("template_id = ?", template.ID).
				Select("COALESCE(MAX(version_no), 0)").
				Scan(&maxVersion).Error; err != nil {
				return err
			}
			version = distillTemplateVersion(template.ID, maxVersion+1, candidate.Markdown, paradigmJSON, paradigm.SchemaVersionParadigmDoc, sampleContext, userID)
			return tx.Create(&version).Error
		}

		templateID := uuid.New()
		versionID := uuid.New()
		name := distillTemplateName(req, docs)
		slug, err := s.uniqueTemplateSlugWithDB(tx, firstNonEmpty(name, "distilled-writing-paradigm"))
		if err != nil {
			return err
		}
		template = models.DocumentTemplate{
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
		if err := tx.Create(&template).Error; err != nil {
			return err
		}
		version = distillTemplateVersion(templateID, 1, candidate.Markdown, paradigmJSON, paradigm.SchemaVersionParadigmDoc, sampleContext, userID)
		version.ID = versionID
		if err := tx.Create(&version).Error; err != nil {
			return err
		}
		if err := tx.Model(&template).Update("default_version_id", version.ID).Error; err != nil {
			return err
		}
		template.DefaultVersionID = &version.ID
		return nil
	})
	if err != nil {
		return nil, err
	}

	return &DistillParadigmResult{
		Template:          template,
		Version:           version,
		Paradigm:          resultParadigm,
		CandidateMarkdown: candidate.Markdown,
		CreatedTemplate:   createdTemplate,
		Notice:            docParadigmDistillNotice,
	}, nil
}

func (s *Service) ParadigmTurn(ctx context.Context, userID uuid.UUID, req ParadigmTurnRequest) (*ParadigmTurnResponse, error) {
	message := strings.TrimSpace(req.Message)
	if message == "" {
		return nil, ErrInvalidRequest
	}
	mode := strings.TrimSpace(req.Mode)
	if mode != "" && mode != "auto" {
		return nil, ErrInvalidRequest
	}
	if s.llm == nil || !s.llm.Available() {
		return nil, ErrParadigmDistillLLMUnavailable
	}

	if len(req.SourceDocumentIDs) > 0 {
		_, docs, err := s.distillSourceDocuments(userID, req.SourceDocumentIDs)
		if err != nil {
			return nil, err
		}
		candidate, err := s.distillParadigmCandidateFromDocuments(ctx, DistillParadigmRequest{
			SourceDocumentIDs: req.SourceDocumentIDs,
			Goal:              message,
			Tuning:            message,
		}, docs)
		if err != nil {
			return nil, err
		}
		return &ParadigmTurnResponse{
			AssistantText:     fmt.Sprintf("已基于 %d 篇源文档蒸馏出候选范式，未写库或修改源文档绑定。", len(docs)),
			CandidateMarkdown: candidate.Markdown,
			CandidateParadigm: candidate.Paradigm,
		}, nil
	}

	currentMarkdown := strings.TrimSpace(req.CurrentMarkdown)
	hasCurrent := currentMarkdown != ""

	if mode == "auto" || !hasCurrent {
		return s.autoSelectParadigmTurn(ctx, userID, message, currentMarkdown)
	}

	return s.refineParadigmTurn(ctx, message, currentMarkdown)
}

func (s *Service) refineParadigmTurn(ctx context.Context, message string, currentMarkdown string) (*ParadigmTurnResponse, error) {
	candidate, err := s.completeParadigmCandidate(ctx, docParadigmRefinerPrompt, buildParadigmRefineUserPrompt(currentMarkdown, message))
	if err != nil {
		return nil, err
	}
	return &ParadigmTurnResponse{
		AssistantText:     "已按精修指令生成候选范式，未写库或修改源文档绑定。",
		CandidateMarkdown: candidate.Markdown,
		CandidateParadigm: candidate.Paradigm,
	}, nil
}

func (s *Service) distillSourceDocuments(userID uuid.UUID, rawIDs []string) ([]uuid.UUID, []*models.Document, error) {
	sourceIDs, err := parseRequiredUUIDs(rawIDs)
	if err != nil {
		return nil, nil, ErrInvalidRequest
	}
	docs := make([]*models.Document, 0, len(sourceIDs))
	for _, sourceID := range sourceIDs {
		doc, err := s.findReadableDocument(userID, sourceID)
		if err != nil {
			return nil, nil, err
		}
		docs = append(docs, doc)
	}
	return sourceIDs, docs, nil
}

func (s *Service) distillParadigmCandidateFromDocuments(ctx context.Context, req DistillParadigmRequest, docs []*models.Document) (*paradigmCandidateResult, error) {
	return s.completeParadigmCandidate(ctx, s.resolveParadigmDistillerPrompt(), buildParadigmDistillUserPrompt(req, docs))
}

func (s *Service) completeParadigmCandidate(ctx context.Context, systemPrompt, userPrompt string) (*paradigmCandidateResult, error) {
	raw, resultModel, err := s.completeRawLLMWithModel(ctx, systemPrompt, userPrompt)
	if err != nil {
		return nil, err
	}
	markdown := stripMarkdownFence(raw)
	if strings.TrimSpace(markdown) == "" {
		return nil, invalidParadigmOutputError(errors.New("empty markdown output"), raw)
	}
	return &paradigmCandidateResult{
		Markdown: markdown,
		Paradigm: tryNormalizeLLMParadigm(raw),
		Raw:      raw,
		Model:    resultModel,
	}, nil
}

func (s *Service) completeRawLLM(ctx context.Context, systemPrompt, userPrompt string) (string, error) {
	raw, _, err := s.completeRawLLMWithModel(ctx, systemPrompt, userPrompt)
	return raw, err
}

func (s *Service) completeRawLLMWithModel(ctx context.Context, systemPrompt, userPrompt string) (string, string, error) {
	if s.llm == nil || !s.llm.Available() {
		return "", "", ErrParadigmDistillLLMUnavailable
	}
	model := s.llmModel
	if model == "" {
		model = "deepseek-chat"
	}
	result, err := s.llm.Complete(ctx, DocumentCompletionRequest{
		Model:        model,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt,
	})
	if err != nil {
		return "", "", fmt.Errorf("%w: %v", ErrParadigmDistillLLMFailed, err)
	}
	if result == nil || strings.TrimSpace(result.Content) == "" {
		return "", "", fmt.Errorf("%w: empty response", ErrParadigmDistillLLMFailed)
	}
	resultModel := result.Model
	if resultModel == "" {
		resultModel = model
	}
	return strings.TrimSpace(result.Content), resultModel, nil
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

func parseRequiredUUIDs(raw []string) ([]uuid.UUID, error) {
	if len(raw) == 0 {
		return nil, ErrInvalidRequest
	}
	out := make([]uuid.UUID, 0, len(raw))
	seen := make(map[uuid.UUID]struct{}, len(raw))
	for _, value := range raw {
		id, err := uuid.Parse(strings.TrimSpace(value))
		if err != nil {
			return nil, err
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	if len(out) == 0 {
		return nil, ErrInvalidRequest
	}
	return out, nil
}

func uuidStrings(ids []uuid.UUID) []string {
	out := make([]string, 0, len(ids))
	for _, id := range ids {
		out = append(out, id.String())
	}
	return out
}

func truncateWithMarker(value string, max int) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "未抽取"
	}
	if max <= 0 {
		return ""
	}
	if len([]rune(value)) <= max {
		return value
	}
	return truncateString(value, max) + "\n\n[…内容超长，已截断…]"
}

func emptyAsUnset(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "未提供"
	}
	return value
}
