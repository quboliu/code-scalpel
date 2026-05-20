package doccollection

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

// DefaultCollectionSlug is the reserved slug for each user's built-in collection.
const DefaultCollectionSlug = "default"

var (
	// ErrCollectionNotFound is returned when a collection is not visible to the user.
	ErrCollectionNotFound = errors.New("document collection not found")
	// ErrDocumentNotFound is returned when a document is not visible to the user.
	ErrDocumentNotFound = errors.New("document not found")
	// ErrSlugConflict indicates the generated slug is unavailable after retries.
	ErrSlugConflict = errors.New("document collection slug already exists")
	// ErrInvalidParent indicates the parent document does not belong to the same collection.
	ErrInvalidParent = errors.New("invalid parent document")
	// ErrInvalidExtractionType is returned when an unknown extraction type is requested.
	ErrInvalidExtractionType = errors.New("invalid extraction type")
)

// ExtractionType is one of the predefined agent workflows that produces an
// attachment slot for a document.
const (
	ExtractionStructure = "structure"
	ExtractionFormat    = "format"
	ExtractionReasoning = "reasoning"
)

// Service handles document collection business logic.
type Service struct {
	db       *gorm.DB
	llm      generationruntime.CompletionProvider
	llmModel string
}

// NewService creates a new document collection service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// WithLLM injects a CompletionProvider so RunExtraction can call a real model.
// Pass nil (or skip the call) to fall back to the placeholder stubs.
func (s *Service) WithLLM(provider generationruntime.CompletionProvider, model string) *Service {
	s.llm = provider
	s.llmModel = model
	return s
}

// ListCollections lists collections owned by the current user. The built-in
// default collection is lazily created on first access so every user always
// has at least one collection available.
func (s *Service) ListCollections(userID uuid.UUID) ([]models.DocumentCollection, error) {
	if _, err := s.EnsureDefaultCollection(userID); err != nil {
		return nil, err
	}

	var collections []models.DocumentCollection
	if err := s.db.Where("owner_id = ?", userID).
		Order("sort_order ASC, created_at ASC").
		Find(&collections).Error; err != nil {
		return nil, err
	}
	return collections, nil
}

// EnsureDefaultCollection returns the user's default collection, creating it
// if missing. The default collection has slug "default" scoped per-user.
func (s *Service) EnsureDefaultCollection(userID uuid.UUID) (*models.DocumentCollection, error) {
	var existing models.DocumentCollection
	err := s.db.Where("owner_id = ? AND slug = ?", userID, DefaultCollectionSlug).
		First(&existing).Error
	if err == nil {
		return &existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	collection := models.DocumentCollection{
		OwnerID:     userID,
		Name:        "我的文档",
		Slug:        DefaultCollectionSlug,
		Icon:        "📚",
		Description: "内置文档集",
		Visibility:  "private",
	}
	if err := s.db.Create(&collection).Error; err != nil {
		// Tolerate race: if another request created it in parallel, re-fetch.
		var retry models.DocumentCollection
		if ferr := s.db.Where("owner_id = ? AND slug = ?", userID, DefaultCollectionSlug).
			First(&retry).Error; ferr == nil {
			return &retry, nil
		}
		return nil, err
	}
	return &collection, nil
}

// CreateCollection creates a new collection owned by the user. A unique slug
// is auto-generated from the name when the caller does not supply one.
func (s *Service) CreateCollection(userID uuid.UUID, req CreateCollectionRequest) (*models.DocumentCollection, error) {
	baseSlug := strings.TrimSpace(req.Slug)
	if baseSlug == "" {
		baseSlug = slugify(req.Name)
	} else {
		baseSlug = slugify(baseSlug)
	}
	if baseSlug == "" {
		baseSlug = "collection"
	}

	if baseSlug == DefaultCollectionSlug {
		baseSlug = "collection"
	}

	slug, err := s.resolveUniqueSlug(userID, baseSlug)
	if err != nil {
		return nil, err
	}

	collection := models.DocumentCollection{
		OwnerID:     userID,
		Name:        strings.TrimSpace(req.Name),
		Slug:        slug,
		Icon:        req.Icon,
		Description: req.Description,
		Visibility:  "private",
	}

	if err := s.db.Create(&collection).Error; err != nil {
		return nil, err
	}
	return &collection, nil
}

// GetCollection fetches a collection owned by the user.
func (s *Service) GetCollection(collectionID, userID uuid.UUID) (*models.DocumentCollection, error) {
	return s.findOwnedCollection(collectionID, userID)
}

// UpdateCollection updates mutable fields on a user-owned collection.
func (s *Service) UpdateCollection(collectionID, userID uuid.UUID, req UpdateCollectionRequest) (*models.DocumentCollection, error) {
	collection, err := s.findOwnedCollection(collectionID, userID)
	if err != nil {
		return nil, err
	}

	updates := map[string]interface{}{}
	if req.Name != nil {
		updates["name"] = strings.TrimSpace(*req.Name)
	}
	if req.Icon != nil {
		updates["icon"] = *req.Icon
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}

	if len(updates) > 0 {
		if err := s.db.Model(collection).Updates(updates).Error; err != nil {
			return nil, err
		}
	}

	if err := s.db.First(collection, "id = ?", collection.ID).Error; err != nil {
		return nil, err
	}
	return collection, nil
}

// DeleteCollection deletes a collection and cascades all documents within it.
func (s *Service) DeleteCollection(collectionID, userID uuid.UUID) error {
	collection, err := s.findOwnedCollection(collectionID, userID)
	if err != nil {
		return err
	}

	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("collection_id = ?", collection.ID).
			Delete(&models.Document{}).Error; err != nil {
			return err
		}
		return tx.Delete(collection).Error
	})
}

// ListDocuments lists documents belonging to a user-owned collection. If tag
// is non-empty, only documents whose tags jsonb array contains that tag are
// returned.
func (s *Service) ListDocuments(collectionID, userID uuid.UUID, tag string) ([]models.Document, error) {
	collection, err := s.findOwnedCollection(collectionID, userID)
	if err != nil {
		return nil, err
	}

	query := s.db.Where("collection_id = ?", collection.ID)
	if tag = strings.TrimSpace(tag); tag != "" {
		tagJSON, _ := json.Marshal([]string{tag})
		query = query.Where("tags::jsonb @> ?::jsonb", string(tagJSON))
	}

	var docs []models.Document
	if err := query.Order("sort_order ASC, created_at ASC").Find(&docs).Error; err != nil {
		return nil, err
	}
	return docs, nil
}

// ListTags aggregates tag occurrences across non-archived documents in a
// user-owned collection, ordered by descending count then name ascending.
func (s *Service) ListTags(collectionID, userID uuid.UUID) ([]TagCount, error) {
	collection, err := s.findOwnedCollection(collectionID, userID)
	if err != nil {
		return nil, err
	}

	type row struct {
		Tag   string
		Count int64
	}
	var rows []row
	sql := `SELECT jsonb_array_elements_text(tags) AS tag, COUNT(*) AS count
		FROM documents
		WHERE collection_id = ? AND is_archived = false
		GROUP BY tag
		ORDER BY count DESC, tag ASC`
	if err := s.db.Raw(sql, collection.ID).Scan(&rows).Error; err != nil {
		return nil, err
	}

	result := make([]TagCount, 0, len(rows))
	for _, r := range rows {
		if r.Tag == "" {
			continue
		}
		result = append(result, TagCount{Name: r.Tag, Count: r.Count})
	}
	return result, nil
}

// CreateDocument creates a new document inside a user-owned collection.
func (s *Service) CreateDocument(collectionID, userID uuid.UUID, req CreateDocumentRequest) (*models.Document, error) {
	collection, err := s.findOwnedCollection(collectionID, userID)
	if err != nil {
		return nil, err
	}

	var parentID *uuid.UUID
	if req.ParentID != nil && *req.ParentID != "" {
		parsed, err := uuid.Parse(*req.ParentID)
		if err != nil {
			return nil, ErrInvalidParent
		}
		var parent models.Document
		if err := s.db.First(&parent, "id = ? AND collection_id = ?", parsed, collection.ID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, ErrInvalidParent
			}
			return nil, err
		}
		parentID = &parsed
	}

	content := normalizeContent(req.Content)

	doc := models.Document{
		CollectionID: collection.ID,
		ParentID:     parentID,
		Title:        strings.TrimSpace(req.Title),
		Icon:         req.Icon,
		Tags:         normalizeTags(req.Tags),
		Content:      content,
		Markdown:     req.Markdown,
		WordCount:    computeWordCount(req.Markdown),
		CreatedBy:    userID,
	}
	if req.Framework != nil {
		doc.Framework = *req.Framework
	}

	if err := s.db.Create(&doc).Error; err != nil {
		return nil, err
	}
	return &doc, nil
}

// GetDocument fetches a document owned (via its collection) by the user.
func (s *Service) GetDocument(documentID, userID uuid.UUID) (*models.Document, error) {
	return s.findOwnedDocument(documentID, userID)
}

// RunExtraction triggers the named agent workflow against the document.
//
// The three workflows (structure / format / reasoning) call the configured
// LLM (DeepSeek by default) with a system prompt tailored to the workflow
// type and the document body as user content. The model's reply is stored
// as markdown in documents.attachments[type]. When the LLM is unavailable
// (no provider injected, missing credentials, etc.) the function falls
// back to a placeholder stub so the API contract still holds.
func (s *Service) RunExtraction(documentID, userID uuid.UUID, extractionType string) (*models.Document, error) {
	doc, err := s.findOwnedDocument(documentID, userID)
	if err != nil {
		return nil, err
	}

	// Resolve the document-extraction skill from the unified `skills` table.
	// task 202605200632-unify-skill-set: doc-extraction workflows are now
	// target_type=document skills; the prompt comes from skill.Prompt.
	var skill models.Skill
	if err := s.db.Where("slug = ? AND target_type = ?",
		extractionType, models.SkillTargetDocument).First(&skill).Error; err != nil {
		return nil, ErrInvalidExtractionType
	}

	var content string
	if s.llm != nil && s.llm.Available() {
		// Hard cap on prompt length so we don't blow the model context.
		// DeepSeek-chat handles ~64K tokens; 32K characters of body is plenty
		// for the extraction agents and keeps cost predictable.
		body := doc.Markdown
		if len(body) > 32000 {
			body = body[:32000] + "\n\n[…内容超长，已截断…]"
		}
		systemPrompt := skill.Prompt
		userPrompt := fmt.Sprintf("文档标题：%s\n\n文档正文：\n%s", doc.Title, body)

		ctx, cancel := context.WithTimeout(context.Background(), 120*time.Second)
		defer cancel()

		model := s.llmModel
		if model == "" {
			model = "deepseek-chat"
		}

		result, llmErr := s.llm.Complete(ctx, generationruntime.CompletionRequest{
			Model:        model,
			SystemPrompt: systemPrompt,
			UserPrompt:   userPrompt,
		})
		if llmErr != nil {
			slog.Warn("doc-extraction LLM call failed, falling back to stub",
				"document_id", doc.ID, "type", extractionType, "error", llmErr)
			content = generateExtractionStub(extractionType, doc)
		} else {
			content = strings.TrimSpace(result.Content)
			if content == "" {
				slog.Warn("doc-extraction LLM returned empty content, falling back to stub",
					"document_id", doc.ID, "type", extractionType)
				content = generateExtractionStub(extractionType, doc)
			} else {
				slog.Info("doc-extraction LLM call success",
					"document_id", doc.ID,
					"type", extractionType,
					"provider", result.Provider,
					"model", result.Model,
					"prompt_tokens", result.Usage.PromptTokens,
					"completion_tokens", result.Usage.CompletionTokens)
			}
		}
	} else {
		slog.Info("doc-extraction LLM not configured, using stub", "type", extractionType)
		content = generateExtractionStub(extractionType, doc)
	}

	// Decode existing attachments dict and merge the new key.
	dict := map[string]interface{}{}
	if doc.Attachments != "" && doc.Attachments != "{}" {
		_ = json.Unmarshal([]byte(doc.Attachments), &dict)
	}
	dict[extractionType] = content

	encoded, err := json.Marshal(dict)
	if err != nil {
		return nil, err
	}

	if err := s.db.Model(&models.Document{}).
		Where("id = ?", doc.ID).
		Update("attachments", string(encoded)).Error; err != nil {
		return nil, err
	}

	doc.Attachments = string(encoded)
	return doc, nil
}

// ListExtractionWorkflows returns the inventory of doc-analysis agents
// for display in the agent workbench. The list is hardcoded to mirror
// the actual implementations in extractionSystemPrompt + RunExtraction.
func (s *Service) ListExtractionWorkflows() []ExtractionWorkflowInfo {
	provider := "stub"
	model := ""
	if s.llm != nil && s.llm.Available() {
		provider = s.llm.Name()
		model = s.llmModel
		if model == "" {
			model = "deepseek-chat"
		}
	}
	// task 202605200632-unify-skill-set: doc-extraction workflows are now rows
	// in the unified `skills` table (target_type=document), not hardcoded.
	var skills []models.Skill
	s.db.Where("target_type = ? AND status = ?",
		models.SkillTargetDocument, models.SkillStatusActive).
		Order("slug").Find(&skills)

	out := make([]ExtractionWorkflowInfo, 0, len(skills))
	for _, sk := range skills {
		var cfg struct {
			OutputShape []string `json:"output_shape"`
		}
		_ = json.Unmarshal([]byte(sk.Config), &cfg)
		out = append(out, ExtractionWorkflowInfo{
			Slug:         sk.Slug,
			Name:         sk.Name,
			Description:  sk.Description,
			Icon:         sk.Icon,
			OutputShape:  cfg.OutputShape,
			SystemPrompt: sk.Prompt,
			BoundTo:      "document",
			LLMProvider:  provider,
			LLMModel:     model,
		})
	}
	return out
}

// generateExtractionStub returns a placeholder markdown describing what the
// agent workflow WILL produce. Replace with the real agent invocation once
// the LLM dispatch loop is wired.
func generateExtractionStub(extractionType string, doc *models.Document) string {
	now := time.Now().Format("2006-01-02 15:04:05")
	wordCount := doc.WordCount
	switch extractionType {
	case ExtractionStructure:
		return "# 结构提取（占位结果）\n\n" +
			"> Agent 工作流尚未接入 LLM。这是「结构提取」agent 即将产出的 markdown 结构。\n\n" +
			"## 元数据\n\n" +
			"- 文档：`" + doc.Title + "`\n" +
			"- 字数：" + itoa(wordCount) + "\n" +
			"- 触发时间：" + now + "\n\n" +
			"## 章节提纲\n\n" +
			"- [ ] 第一节\n- [ ] 第二节\n- [ ] 第三节\n\n" +
			"## 关键概念\n\n" +
			"| 概念 | 来源段落 | 说明 |\n|---|---|---|\n| TODO | TODO | TODO |\n\n" +
			"---\n\n*接入 LLM 后，本块将自动填充正文里的章节提纲、关键概念列表、概念图。*"
	case ExtractionFormat:
		return "# 格式规则（占位结果）\n\n" +
			"> Agent 工作流尚未接入 LLM。这是「格式规则」agent 即将产出的 markdown 结构。\n\n" +
			"## 文档采用的写作约定\n\n" +
			"- 标题层级：H1 文档名 / H2 章节 / H3 子节\n" +
			"- 列表风格：TODO（接入 LLM 后自动检测）\n" +
			"- 代码块语言标注：TODO\n\n" +
			"## 风格要点\n\n" +
			"- 段落长度：TODO\n- 用词倾向：TODO\n\n" +
			"---\n\n*触发时间：" + now + "*"
	case ExtractionReasoning:
		return "# 推理流（占位结果）\n\n" +
			"> Agent 工作流尚未接入 LLM。这是「推理流」agent 即将产出的 markdown 结构。\n\n" +
			"## 论证主线\n\n" +
			"1. **前提**：TODO\n2. **推论**：TODO\n3. **结论**：TODO\n\n" +
			"## 子论点拆解\n\n" +
			"- 主张 A → 证据 → 反驳 → 回应\n- 主张 B → 证据 → 反驳 → 回应\n\n" +
			"---\n\n*触发时间：" + now + "*"
	}
	return ""
}

func itoa(i int) string {
	return strconv.Itoa(i)
}

// UpdateDocument applies a partial update to a user-owned document.
func (s *Service) UpdateDocument(documentID, userID uuid.UUID, req UpdateDocumentRequest) (*models.Document, error) {
	doc, err := s.findOwnedDocument(documentID, userID)
	if err != nil {
		return nil, err
	}

	updates := map[string]interface{}{}
	if req.Title != nil {
		updates["title"] = strings.TrimSpace(*req.Title)
	}
	if req.Icon != nil {
		updates["icon"] = *req.Icon
	}
	if req.Tags != nil {
		updates["tags"] = normalizeTags(*req.Tags)
	}
	if req.Content != nil {
		updates["content"] = normalizeContent(*req.Content)
	}
	if req.Markdown != nil {
		updates["markdown"] = *req.Markdown
		updates["word_count"] = computeWordCount(*req.Markdown)
	}
	if req.Framework != nil {
		updates["framework"] = *req.Framework
	}
	if len(req.Attachments) > 0 {
		var probe map[string]any
		if err := json.Unmarshal(req.Attachments, &probe); err != nil {
			return nil, fmt.Errorf("invalid attachments payload: %w", err)
		}
		updates["attachments"] = string(req.Attachments)
	}
	if req.IsArchived != nil {
		updates["is_archived"] = *req.IsArchived
	}

	if len(updates) > 0 {
		if err := s.db.Model(doc).Updates(updates).Error; err != nil {
			return nil, err
		}
	}

	if err := s.db.First(doc, "id = ?", doc.ID).Error; err != nil {
		return nil, err
	}
	return doc, nil
}

// DeleteDocument deletes a user-owned document.
func (s *Service) DeleteDocument(documentID, userID uuid.UUID) error {
	doc, err := s.findOwnedDocument(documentID, userID)
	if err != nil {
		return err
	}
	return s.db.Delete(doc).Error
}

func (s *Service) findOwnedCollection(collectionID, userID uuid.UUID) (*models.DocumentCollection, error) {
	var collection models.DocumentCollection
	if err := s.db.First(&collection, "id = ? AND owner_id = ?", collectionID, userID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrCollectionNotFound
		}
		return nil, err
	}
	return &collection, nil
}

func (s *Service) findOwnedDocument(documentID, userID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	if err := s.db.First(&doc, "id = ? AND created_by = ?", documentID, userID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}

	// Defence in depth: confirm the parent collection is still owned by the user.
	var count int64
	if err := s.db.Model(&models.DocumentCollection{}).
		Where("id = ? AND owner_id = ?", doc.CollectionID, userID).
		Count(&count).Error; err != nil {
		return nil, err
	}
	if count == 0 {
		return nil, ErrDocumentNotFound
	}
	return &doc, nil
}

// resolveUniqueSlug returns a slug that does not collide with existing rows,
// retrying with numeric suffixes until a free slot is found.
func (s *Service) resolveUniqueSlug(ownerID uuid.UUID, baseSlug string) (string, error) {
	candidate := baseSlug
	for i := 2; i < 100; i++ {
		var count int64
		if err := s.db.Model(&models.DocumentCollection{}).
			Where("owner_id = ? AND slug = ?", ownerID, candidate).
			Count(&count).Error; err != nil {
			return "", err
		}
		if count == 0 {
			return candidate, nil
		}
		candidate = fmt.Sprintf("%s-%d", baseSlug, i)
	}
	return "", ErrSlugConflict
}

// slugify produces a lowercase hyphenated slug, stripping non-alphanumerics.
func slugify(raw string) string {
	lower := strings.ToLower(strings.TrimSpace(raw))
	var b strings.Builder
	prevHyphen := false
	for _, r := range lower {
		switch {
		case (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9'):
			b.WriteRune(r)
			prevHyphen = false
		case r == ' ' || r == '-' || r == '_':
			if !prevHyphen && b.Len() > 0 {
				b.WriteRune('-')
				prevHyphen = true
			}
		}
	}
	return strings.TrimRight(b.String(), "-")
}

// computeWordCount returns a naive whitespace-delimited word count.
func computeWordCount(markdown string) int {
	if markdown == "" {
		return 0
	}
	return len(strings.Fields(markdown))
}

// normalizeContent returns the JSON payload as string, defaulting to an empty object.
func normalizeContent(raw []byte) string {
	if len(raw) == 0 {
		return "{}"
	}
	return string(raw)
}

// normalizeTags serializes a slice of tags to a JSON string, defaulting to "[]".
func normalizeTags(tags []string) string {
	if len(tags) == 0 {
		return "[]"
	}
	cleaned := make([]string, 0, len(tags))
	seen := make(map[string]struct{}, len(tags))
	for _, t := range tags {
		t = strings.TrimSpace(t)
		if t == "" {
			continue
		}
		if _, ok := seen[t]; ok {
			continue
		}
		seen[t] = struct{}{}
		cleaned = append(cleaned, t)
	}
	if len(cleaned) == 0 {
		return "[]"
	}
	b, err := json.Marshal(cleaned)
	if err != nil {
		return "[]"
	}
	return string(b)
}
