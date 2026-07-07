package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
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
		if _, err := s.findMutableTemplateWithRepo(s.repo, userID, *targetTemplateID); err != nil {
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

	persisted, err := s.persistDistilledParadigm(userID, req, docs, sourceIDs, targetTemplateID, candidate, paradigmJSON)
	if err != nil {
		return nil, err
	}

	return &DistillParadigmResult{
		Template:          persisted.Template,
		Version:           persisted.Version,
		Paradigm:          resultParadigm,
		CandidateMarkdown: candidate.Markdown,
		CreatedTemplate:   persisted.CreatedTemplate,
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
