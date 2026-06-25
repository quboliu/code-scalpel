package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const docParadigmAutoSelectMaxDocuments = 100

const docParadigmAutoSelectPrompt = `你是「写作范式蒸馏的选材助手」。用户想蒸馏一套写作范式，给了你一段需求描述和一份文档目录（每篇含 id、标题、标签、摘要）。请从目录中挑出最适合作为蒸馏源的文档（宁缺毋滥，挑风格/主题/方法论相近的，通常 2-6 篇）。严格输出 JSON：{"selected":[{"id":"<doc id>","reason":"为什么选它"}]}，不要任何额外文字或代码围栏。若目录里没有合适的，selected 返回空数组。`

type paradigmAutoSelectChoice struct {
	ID     string `json:"id"`
	Reason string `json:"reason"`
}

type paradigmAutoSelectOutput struct {
	Selected []paradigmAutoSelectChoice `json:"selected"`
}

type paradigmDocumentCatalogueEntry struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	Tags      []string `json:"tags"`
	Summary   string   `json:"summary"`
	WordCount int      `json:"word_count"`
}

func (s *Service) autoSelectParadigmTurn(ctx context.Context, userID uuid.UUID, message string, currentMarkdown string) (*ParadigmTurnResponse, error) {
	docs, truncated, err := s.listParadigmAutoSelectDocuments(userID, docParadigmAutoSelectMaxDocuments)
	if err != nil {
		return nil, err
	}
	if truncated {
		log.Printf("doccreation paradigm auto-select catalog truncated: user_id=%s limit=%d", userID, docParadigmAutoSelectMaxDocuments)
	}
	if len(docs) == 0 {
		return noParadigmSourceResponse(currentMarkdown, "没有可用于蒸馏的文档。请先创建或选择源文档后再试。"), nil
	}

	raw, err := s.completeRawLLM(ctx, docParadigmAutoSelectPrompt, buildParadigmAutoSelectUserPrompt(message, docs, truncated))
	if err != nil {
		return nil, err
	}
	choices, err := parseParadigmAutoSelectOutput(raw)
	if err != nil {
		return nil, err
	}
	selectedDocs, selectedSources, err := s.filterAutoSelectedDocuments(userID, docs, choices)
	if err != nil {
		return nil, err
	}
	if len(selectedDocs) == 0 {
		return noParadigmSourceResponse(currentMarkdown, "没有找到适合作为蒸馏源的文档，因此未生成新的候选范式。"), nil
	}

	candidate, err := s.distillParadigmCandidateFromDocuments(ctx, DistillParadigmRequest{
		Goal:   message,
		Tuning: message,
	}, selectedDocs)
	if err != nil {
		return nil, err
	}
	return &ParadigmTurnResponse{
		AssistantText:     fmt.Sprintf("已自动选择 %d 篇文档并蒸馏出候选范式，未写库或修改源文档绑定。", len(selectedDocs)),
		CandidateMarkdown: candidate.Markdown,
		CandidateParadigm: candidate.Paradigm,
		SelectedSources:   selectedSources,
	}, nil
}

func noParadigmSourceResponse(currentMarkdown string, assistantText string) *ParadigmTurnResponse {
	return &ParadigmTurnResponse{
		AssistantText:     assistantText,
		CandidateMarkdown: strings.TrimSpace(currentMarkdown),
	}
}

func buildParadigmAutoSelectUserPrompt(message string, docs []models.Document, truncated bool) string {
	entries := make([]paradigmDocumentCatalogueEntry, 0, len(docs))
	for i := range docs {
		doc := docs[i]
		entries = append(entries, paradigmDocumentCatalogueEntry{
			ID:        doc.ID.String(),
			Title:     emptyAsUnset(doc.Title),
			Tags:      storedStringArray(doc.Tags),
			Summary:   documentCatalogueSummary(doc),
			WordCount: doc.WordCount,
		})
	}
	catalogueJSON, err := json.MarshalIndent(entries, "", "  ")
	if err != nil {
		catalogueJSON = []byte("[]")
	}

	var b strings.Builder
	b.WriteString("需求：\n")
	b.WriteString(strings.TrimSpace(message))
	b.WriteString("\n\n文档目录：\n")
	if truncated {
		fmt.Fprintf(&b, "目录超过 %d 篇，仅提供最近更新的前 %d 篇。\n", docParadigmAutoSelectMaxDocuments, docParadigmAutoSelectMaxDocuments)
	}
	b.Write(catalogueJSON)
	return b.String()
}

func documentCatalogueSummary(doc models.Document) string {
	text := strings.TrimSpace(doc.Markdown)
	if text == "" {
		return "未提供"
	}
	for _, part := range strings.Split(text, "\n\n") {
		part = strings.TrimSpace(part)
		if part != "" {
			return truncateWithMarker(part, 500)
		}
	}
	return truncateWithMarker(text, 500)
}

func parseParadigmAutoSelectOutput(raw string) ([]paradigmAutoSelectChoice, error) {
	var output paradigmAutoSelectOutput
	if err := json.Unmarshal([]byte(raw), &output); err != nil {
		return nil, invalidParadigmOutputError(err, raw)
	}
	if output.Selected == nil {
		return nil, invalidParadigmOutputError(errors.New("missing selected array"), raw)
	}
	return output.Selected, nil
}

func (s *Service) filterAutoSelectedDocuments(userID uuid.UUID, catalog []models.Document, choices []paradigmAutoSelectChoice) ([]*models.Document, []ParadigmTurnSelectedSourceResponse, error) {
	catalogueByID := make(map[uuid.UUID]models.Document, len(catalog))
	for i := range catalog {
		doc := catalog[i]
		catalogueByID[doc.ID] = doc
	}

	docs := make([]*models.Document, 0, len(choices))
	sources := make([]ParadigmTurnSelectedSourceResponse, 0, len(choices))
	seen := make(map[uuid.UUID]struct{}, len(choices))
	for _, choice := range choices {
		id, err := uuid.Parse(strings.TrimSpace(choice.ID))
		if err != nil {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		catalogueDoc, ok := catalogueByID[id]
		if !ok {
			continue
		}
		doc, err := s.findReadableDocument(userID, id)
		if err != nil {
			if errors.Is(err, ErrDocumentNotFound) {
				continue
			}
			return nil, nil, err
		}
		seen[id] = struct{}{}
		reason := strings.TrimSpace(choice.Reason)
		if reason == "" {
			reason = "与需求匹配。"
		}
		title := strings.TrimSpace(doc.Title)
		if title == "" {
			title = catalogueDoc.Title
		}
		docs = append(docs, doc)
		sources = append(sources, ParadigmTurnSelectedSourceResponse{
			ID:     id.String(),
			Title:  title,
			Reason: reason,
		})
	}
	return docs, sources, nil
}

func (s *Service) listParadigmAutoSelectDocuments(userID uuid.UUID, limit int) ([]models.Document, bool, error) {
	docs, _, truncated, err := s.listSourceDocumentsRaw(userID, limit)
	return docs, truncated, err
}
