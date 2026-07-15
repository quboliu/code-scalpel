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
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmextraction"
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
	// ErrInvalidArgument is returned when a request parameter is empty / malformed.
	// Task 202605240500-doc-collections-pr2 引入：tag CRUD 与 pin 切换的校验失败。
	ErrInvalidArgument = errors.New("invalid argument")
	// ErrProtectedCollection is returned when a reserved system collection cannot be deleted.
	ErrProtectedCollection = errors.New("document collection is protected")
	// ErrVersionConflict is returned when publish sees a stale expected revision.
	ErrVersionConflict = errors.New("document revision conflict")
	// ErrForkAlreadyExists is returned when owner already has an active fork of the same source.
	ErrForkAlreadyExists = errors.New("document fork already exists")
	// ErrTemplateVersionNotFound is returned when a requested template version is missing or not visible.
	ErrTemplateVersionNotFound = errors.New("document template version not found")
	// ErrDocumentTemplateNotBound is returned when a document has no current template binding.
	ErrDocumentTemplateNotBound = errors.New("document template not bound")
	// ErrTemplateDefaultVersionMissing is returned when an upgrade target cannot be resolved.
	ErrTemplateDefaultVersionMissing = errors.New("document template default version missing")
)

// ExtractionType is one of the predefined agent workflows that produces an
// attachment slot for a document.
const (
	ExtractionStructure = "structure"
	ExtractionFormat    = "format"
	ExtractionReasoning = "reasoning"
)

// PublicDocumentListFilter controls GET /public/documents.
type PublicDocumentListFilter struct {
	Page     int
	PageSize int
	Query    string
}

// StudioDocumentListFilter holds the owner-scoped filters needed by Studio.
type StudioDocumentListFilter struct {
	Query  string
	Status string // "draft" / "published" / "all"; invalid values are ignored by this layer
	// IDs, when non-nil, restricts results to this id set (Studio label filter).
	// A non-nil empty slice means "no candidates" → empty result.
	IDs []uuid.UUID
}

// Service handles document collection business logic.
// SpaceWriteBacker 把 Document 的 markdown 回写到来源 codeset space 文件
// （双向绑定 Document→space 方向）。由 space service 实现，构造后注入。
// task 202606051346-codeset-document-two-way-binding。
type SpaceWriteBacker interface {
	WriteBackDocumentMarkdown(ctx context.Context, spaceItemID, userID uuid.UUID, markdown, summary string) error
}

type Service struct {
	repo                       Repository
	llm                        generationruntime.CompletionProvider
	llmModel                   string
	spaceWriteBacker           SpaceWriteBacker
	paradigmExtractionEnqueuer paradigmextraction.Enqueuer
}

// WithSpaceWriteBacker 注入 space 回写器，启用「Document 保存 → 回写 codeset 原文件」。
func (s *Service) WithSpaceWriteBacker(w SpaceWriteBacker) *Service {
	s.spaceWriteBacker = w
	return s
}

// NewService creates a new document collection service bound to repo.
func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

// WithLLM injects a CompletionProvider so RunExtraction can call a real model.
// Pass nil (or skip the call) to fall back to the placeholder stubs.
func (s *Service) WithLLM(provider generationruntime.CompletionProvider, model string) *Service {
	s.llm = provider
	s.llmModel = model
	return s
}

// WithParadigmExtractionEnqueuer wires the best-effort system-paradigm
// extraction hook used by eligible document content-save paths.
func (s *Service) WithParadigmExtractionEnqueuer(enqueuer paradigmextraction.Enqueuer) *Service {
	s.paradigmExtractionEnqueuer = enqueuer
	return s
}

// ListCollections lists collections owned by the current user. The built-in
// default collection is lazily created on first access so every user always
// has at least one collection available.
func (s *Service) ListCollections(userID uuid.UUID) ([]models.DocumentCollection, error) {
	ctx := context.Background()
	if _, err := s.EnsureDefaultCollection(userID); err != nil {
		return nil, err
	}
	return s.repo.ListCollectionsOwnedBy(ctx, userID)
}

// EnsureDefaultCollection returns the user's default collection, creating it
// if missing. The default collection has slug "default" scoped per-user.
func (s *Service) EnsureDefaultCollection(userID uuid.UUID) (*models.DocumentCollection, error) {
	ctx := context.Background()
	existing, err := s.repo.FindCollectionBySlug(ctx, userID, DefaultCollectionSlug)
	if err == nil {
		return existing, nil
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
	}
	if err := s.repo.CreateCollection(ctx, &collection); err != nil {
		// Tolerate race: if another request created it in parallel, re-fetch.
		if retry, ferr := s.repo.FindCollectionBySlug(ctx, userID, DefaultCollectionSlug); ferr == nil {
			return retry, nil
		}
		return nil, err
	}
	return &collection, nil
}

// CreateCollection creates a new collection owned by the user. A unique slug
// is auto-generated from the name when the caller does not supply one.
func (s *Service) CreateCollection(userID uuid.UUID, req CreateCollectionRequest) (*models.DocumentCollection, error) {
	ctx := context.Background()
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

	slug, err := s.resolveUniqueSlug(ctx, userID, baseSlug)
	if err != nil {
		return nil, err
	}

	collection := models.DocumentCollection{
		OwnerID:     userID,
		Name:        strings.TrimSpace(req.Name),
		Slug:        slug,
		Icon:        req.Icon,
		Description: req.Description,
	}

	if err := s.repo.CreateCollection(ctx, &collection); err != nil {
		return nil, err
	}
	return &collection, nil
}

// GetCollection fetches a collection owned by the user.
func (s *Service) GetCollection(collectionID, userID uuid.UUID) (*models.DocumentCollection, error) {
	return s.findOwnedCollection(context.Background(), collectionID, userID)
}

// UpdateCollection updates mutable fields on a user-owned collection.
func (s *Service) UpdateCollection(collectionID, userID uuid.UUID, req UpdateCollectionRequest) (*models.DocumentCollection, error) {
	ctx := context.Background()
	collection, err := s.findOwnedCollection(ctx, collectionID, userID)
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
		if err := s.repo.UpdateCollectionFields(ctx, collection.ID, updates); err != nil {
			return nil, err
		}
	}

	reloaded, err := s.repo.FindCollectionByID(ctx, collection.ID)
	if err != nil {
		return nil, err
	}
	return reloaded, nil
}

// DeleteCollection deletes a collection and cascades all documents within it.
func (s *Service) DeleteCollection(collectionID, userID uuid.UUID) error {
	ctx := context.Background()
	collection, err := s.findOwnedCollection(ctx, collectionID, userID)
	if err != nil {
		return err
	}
	if collection.Slug == models.CreationDraftsCollectionSlug {
		return ErrProtectedCollection
	}

	return s.repo.DeleteCollectionCascade(ctx, collection.ID)
}

// ListDocuments lists documents belonging to a user-owned collection. If tag
// is non-empty, only documents whose tags jsonb array contains that tag are
// returned.
func (s *Service) ListDocuments(collectionID, userID uuid.UUID, tag string) ([]models.Document, error) {
	ctx := context.Background()
	collection, err := s.findOwnedCollection(ctx, collectionID, userID)
	if err != nil {
		return nil, err
	}

	docs, err := s.repo.ListDocumentsByCollection(ctx, collection.ID, strings.TrimSpace(tag))
	if err != nil {
		return nil, err
	}
	if err := s.applyDocumentPublishState(ctx, docs); err != nil {
		return nil, err
	}
	return docs, nil
}

// ListPublicDocuments lists documents that have an explicit published
// revision. Returned body fields are overwritten with the published snapshot.
func (s *Service) ListPublicDocuments(filter PublicDocumentListFilter) ([]models.Document, int64, error) {
	ctx := context.Background()
	if filter.Page < 1 {
		filter.Page = 1
	}
	if filter.PageSize < 1 {
		filter.PageSize = 30
	}
	if filter.PageSize > 100 {
		filter.PageSize = 100
	}

	docs, total, err := s.repo.ListPublicDocuments(ctx, filter)
	if err != nil {
		return nil, 0, err
	}
	if err := s.applyPublishedSnapshotsForPublic(ctx, docs); err != nil {
		return nil, 0, err
	}
	return docs, total, nil
}

// ListOwnedDocumentsForStudio returns the caller's own non-archived documents
// across all owned collections.
func (s *Service) ListOwnedDocumentsForStudio(userID uuid.UUID, filter StudioDocumentListFilter) ([]models.Document, error) {
	ctx := context.Background()

	// Label filter: nil = no restriction; empty = no candidates → empty result.
	if filter.IDs != nil && len(filter.IDs) == 0 {
		return []models.Document{}, nil
	}

	docs, err := s.repo.ListOwnedDocumentsForStudio(ctx, userID, filter)
	if err != nil {
		return nil, err
	}
	if err := s.applyDocumentPublishState(ctx, docs); err != nil {
		return nil, err
	}
	return docs, nil
}

// ListTags aggregates tag occurrences across non-archived documents in a
// user-owned collection, ordered by descending count then name ascending.
//
// Task 202605240500：LEFT JOIN tag_metadata 带出 namespace / color。无
// metadata 行时回退 namespace='user' / color=”，前端 fallback hash 配色。
func (s *Service) ListTags(collectionID, userID uuid.UUID) ([]TagCount, error) {
	ctx := context.Background()
	collection, err := s.findOwnedCollection(ctx, collectionID, userID)
	if err != nil {
		return nil, err
	}

	rows, err := s.repo.ListTagCounts(ctx, collection.ID)
	if err != nil {
		return nil, err
	}

	result := make([]TagCount, 0, len(rows))
	for _, r := range rows {
		if r.Tag == "" {
			continue
		}
		result = append(result, TagCount{
			Name:      r.Tag,
			Count:     r.Count,
			Namespace: r.Namespace,
			Color:     r.Color,
		})
	}
	return result, nil
}

// --- Task 202605240500-doc-collections-pr2：Tag/Pin CRUD ---

// UpdateTag 修改 tag 元信息（color / description / namespace），可选 rename。
// rename 只影响该 collection 的 documents；tag_metadata 是全局共享的，若多
// collection 共用该 name，rename 会跨 collection 改名——这是 known trade-off
// （一个 user 通常只有一个 default collection；多 collection 跨用同名 tag 场景
// 极少）。事务细节见 Repository.UpsertTagAndMaybeRename。
func (s *Service) UpdateTag(collectionID, userID uuid.UUID, name string, req UpdateTagRequest) (*TagCount, error) {
	ctx := context.Background()
	if _, err := s.findOwnedCollection(ctx, collectionID, userID); err != nil {
		return nil, err
	}
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, ErrInvalidArgument
	}

	finalName := name
	if req.NewName != nil {
		newName := strings.TrimSpace(*req.NewName)
		if newName == "" {
			return nil, ErrInvalidArgument
		}
		finalName = newName
	}

	if err := s.repo.UpsertTagAndMaybeRename(ctx, collectionID, userID, name, finalName, req); err != nil {
		return nil, err
	}

	// 返回最新 TagCount
	tags, err := s.ListTags(collectionID, userID)
	if err != nil {
		return nil, err
	}
	for _, t := range tags {
		if t.Name == finalName {
			return &t, nil
		}
	}
	// 若 doc 已无该 tag（rename 后立刻请求），仍构造一个 zero-count 响应
	return &TagCount{Name: finalName, Count: 0, Namespace: models.TagNamespaceUser}, nil
}

// DeleteTag 从 collection 下所有 documents.tags 数组中移除该 name，并删 tag_metadata 行。
func (s *Service) DeleteTag(collectionID, userID uuid.UUID, name string) error {
	ctx := context.Background()
	if _, err := s.findOwnedCollection(ctx, collectionID, userID); err != nil {
		return err
	}
	name = strings.TrimSpace(name)
	if name == "" {
		return ErrInvalidArgument
	}
	return s.repo.RemoveTagEverywhere(ctx, collectionID, name)
}

// MergeTags 把 from 的所有出现替换为 to（自动去重），删 from 的 metadata。
// 等价于「rename from → to」，但保留 to 已有的 metadata（color/namespace）。
func (s *Service) MergeTags(collectionID, userID uuid.UUID, req MergeTagsRequest) error {
	ctx := context.Background()
	if _, err := s.findOwnedCollection(ctx, collectionID, userID); err != nil {
		return err
	}
	from := strings.TrimSpace(req.From)
	to := strings.TrimSpace(req.To)
	if from == "" || to == "" {
		return ErrInvalidArgument
	}
	if from == to {
		return nil // no-op
	}

	return s.repo.MergeTagEverywhere(ctx, collectionID, from, to)
}

// CreateFromSpaceFile 在 userID 的 default collection 里建一篇独立 Document，
// 内容来自 Space 文件的当前快照（title=文件名，markdown=当前内容）。
// 新文档私有（published_revision_id=NULL），SourceSpaceItemID 记录溯源血缘。
// Space 原文件不变、不双向同步。
//
// task 202606012200-phase-c2-promote（Phase C2 按需提升）
func (s *Service) CreateFromSpaceFile(userID, spaceItemID uuid.UUID, title, markdown string, spaceUpdatedAt time.Time) (*models.Document, error) {
	ctx := context.Background()
	// 幂等 get-or-create：若该用户已从同一 SpaceItem 接入过未归档文档，直接返回它，
	// 不再重复建副本（懒接入语义，task 202606050400 续作）。
	existing, err := s.repo.FindActiveDocumentBySpaceSource(ctx, userID, spaceItemID)
	if err == nil {
		// 双向绑定「打开刷新」：space 比 doc 新且内容不同 → 用 space 内容刷新 doc，
		// 时间戳护栏避免回退「已编辑但回写滞后」的 doc（task 202606051346）。
		if spaceUpdatedAt.After(existing.UpdatedAt) && existing.Markdown != markdown {
			if err := s.repo.UpdateDocumentFields(ctx, existing.ID, map[string]interface{}{
				"markdown":   markdown,
				"word_count": computeWordCount(markdown),
			}); err != nil {
				return nil, err
			}
			existing.Markdown = markdown
			existing.WordCount = computeWordCount(markdown)
			s.enqueueParadigmExtractionBestEffort(existing.ID, existing.Markdown, existing.Content)
		}
		return existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	defaultCol, err := s.EnsureDefaultCollection(userID)
	if err != nil {
		return nil, err
	}
	doc := models.Document{
		CollectionID:      defaultCol.ID,
		OwnerID:           userID,
		Visibility:        models.DocumentVisibilityPrivate,
		Title:             strings.TrimSpace(title),
		Tags:              "[]",
		Content:           "{}",
		Markdown:          markdown,
		WordCount:         computeWordCount(markdown),
		CreatedBy:         userID,
		SourceSpaceItemID: &spaceItemID,
	}
	if err := s.repo.CreateDocument(ctx, &doc); err != nil {
		return nil, err
	}
	s.enqueueParadigmExtractionBestEffort(doc.ID, doc.Markdown, doc.Content)
	doc.HasUnpublishedChanges = true
	return &doc, nil
}

// ForkDocument 在 userID 的 default collection 里创建 srcID 的 fork 副本。
// 安全判定：srcID 必须有 published_revision_id（公开已发布文档），否则返回 ErrDocumentNotFound。
// fork 者可以 fork 自己的已发布文档。fork 后断开上游联动（forked_from 仅记血缘）。
//
// TODO(market): reference 借用（指针模式）不做，留 TODO。
func (s *Service) ForkDocument(userID, srcID uuid.UUID) (*models.Document, error) {
	ctx := context.Background()
	// 1. 取源文档，必须有 published_revision_id（公开已发布）。
	src, err := s.repo.FindPublishedDocumentPublic(ctx, srcID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	if existingID, err := s.repo.ExistingActiveDocumentFork(ctx, userID, srcID); err != nil {
		return nil, err
	} else if existingID != nil {
		return nil, fmt.Errorf("%w: existing fork %s", ErrForkAlreadyExists, existingID.String())
	}

	// 2. 取发布快照（markdown/content）供 fork 副本初始化。
	var publishedMarkdown string
	var publishedContent string
	if src.PublishedRevisionID != nil {
		if rev, err := s.repo.FindRevisionByID(ctx, *src.PublishedRevisionID); err == nil {
			publishedMarkdown = rev.MarkdownSnapshot
			publishedContent = normalizeContent([]byte(rev.ContentSnapshot))
		}
	}
	if publishedMarkdown == "" {
		publishedMarkdown = src.Markdown
	}
	if publishedContent == "" {
		publishedContent = normalizeContent([]byte(src.Content))
	}

	// 3. 确保调用者有 default collection。
	defaultCol, err := s.EnsureDefaultCollection(userID)
	if err != nil {
		return nil, err
	}

	// 4. 建 fork 副本：私有（published_revision_id=NULL），血缘=srcID。
	forkTitle := src.Title + " (fork)"
	newDoc := models.Document{
		CollectionID:        defaultCol.ID,
		OwnerID:             userID,
		Visibility:          models.DocumentVisibilityPrivate,
		Title:               forkTitle,
		Icon:                src.Icon,
		Tags:                src.Tags,
		Content:             publishedContent,
		Markdown:            publishedMarkdown,
		WordCount:           computeWordCount(publishedMarkdown),
		CreatedBy:           userID,
		ForkedFromID:        &srcID,
		ForkedFromVersionID: src.PublishedRevisionID,
	}
	if err := s.repo.CreateDocument(ctx, &newDoc); err != nil {
		return nil, err
	}
	s.enqueueParadigmExtractionBestEffort(newDoc.ID, newDoc.Markdown, newDoc.Content)
	newDoc.HasUnpublishedChanges = true
	return &newDoc, nil
}

// RunAutoTag 让 LLM 阅读 doc.markdown，抽 3-5 个核心标签。
//
// Task 202605240500-doc-collections-pr2 PR2c：
//   - 复用 skill 表的 `auto_tag` prompt（seed_skills.go 里 documentSkills 内）
//   - 直接调 generationruntime.CompletionProvider（不走 RunExtraction 链路，
//     因为后者是写 attachments，而 auto-tag 写的是 documents.tags）
//   - 解析严格 JSON `{"tags": [...]}` —— 解析失败返 error，**不写 stub**
//     避免污染用户数据
//   - 把新 tags 合并到 documents.tags（已有 user tag 保留在前，新增 auto
//     tag 追加去重）
//   - 对每个新增的 auto tag upsert 一行 tag_metadata(name, namespace='auto')
//
// 返回最终合并后的 tags 列表。
func (s *Service) RunAutoTag(ctx context.Context, documentID, userID uuid.UUID) ([]string, error) {
	doc, err := s.findOwnedDocument(ctx, documentID, userID)
	if err != nil {
		return nil, err
	}
	if s.llm == nil || !s.llm.Available() {
		return nil, errors.New("LLM provider not configured")
	}

	// 1. 取 auto_tag skill 的 prompt
	skill, err := s.repo.FindSkillBySlug(ctx, "auto_tag", models.SkillTargetDocument)
	if err != nil {
		return nil, fmt.Errorf("auto_tag skill not seeded: %w", err)
	}

	// 2. 现有 user tags（注入 prompt 防重复建议）
	var existingTags []string
	_ = json.Unmarshal([]byte(doc.Tags), &existingTags)
	existingTagsJSON, _ := json.Marshal(existingTags)
	prompt := strings.ReplaceAll(skill.Prompt, "{existing_tags}", string(existingTagsJSON))

	// 3. 调 LLM
	body := strings.TrimSpace(doc.Markdown)
	if body == "" {
		return nil, errors.New("document markdown is empty")
	}
	model := s.llmModel
	if model == "" {
		model = "auto"
	}
	res, err := s.llm.Complete(ctx, generationruntime.CompletionRequest{
		Model:        model,
		SystemPrompt: prompt,
		UserPrompt:   fmt.Sprintf("文档标题：%s\n\n文档正文：\n%s", doc.Title, body),
	})
	if err != nil {
		return nil, fmt.Errorf("LLM call failed: %w", err)
	}

	// 4. 解析严格 JSON
	content := strings.TrimSpace(res.Content)
	// 容忍 LLM 偶尔加 fence
	content = strings.TrimPrefix(content, "```json")
	content = strings.TrimPrefix(content, "```")
	content = strings.TrimSuffix(content, "```")
	content = strings.TrimSpace(content)
	var parsed struct {
		Tags []string `json:"tags"`
	}
	if err := json.Unmarshal([]byte(content), &parsed); err != nil {
		return nil, fmt.Errorf("LLM output is not valid JSON: %w (raw: %q)", err, truncate(content, 200))
	}

	// 5. 合并：user tags 在前 + 新增 auto tags 在后，整体去重
	merged := make([]string, 0, len(existingTags)+len(parsed.Tags))
	seen := make(map[string]bool)
	for _, t := range existingTags {
		t = strings.TrimSpace(t)
		if t == "" || seen[t] {
			continue
		}
		seen[t] = true
		merged = append(merged, t)
	}
	added := make([]string, 0, len(parsed.Tags))
	for _, t := range parsed.Tags {
		t = strings.TrimSpace(strings.ToLower(t))
		if t == "" || seen[t] {
			continue
		}
		seen[t] = true
		merged = append(merged, t)
		added = append(added, t)
	}

	// 6. 写回 documents.tags + upsert tag_metadata
	if err := s.repo.MergeAutoTags(ctx, doc.ID, merged, added, userID); err != nil {
		return nil, err
	}

	return merged, nil
}

// truncate 给 LLM 解析失败错误日志用，避免 prompt 全量回显。
func truncate(s string, max int) string {
	if len(s) <= max {
		return s
	}
	return s[:max] + "..."
}

// PinDocument 切换 documents.is_pinned。
func (s *Service) PinDocument(documentID, userID uuid.UUID, isPinned bool) (*models.Document, error) {
	ctx := context.Background()
	doc, err := s.findOwnedDocument(ctx, documentID, userID)
	if err != nil {
		return nil, err
	}
	if err := s.repo.UpdateDocumentFields(ctx, doc.ID, map[string]interface{}{"is_pinned": isPinned}); err != nil {
		return nil, err
	}
	reloaded, err := s.repo.FindDocumentByID(ctx, doc.ID)
	if err != nil {
		return nil, err
	}
	if err := s.applyDocumentPublishStateToDocument(ctx, reloaded); err != nil {
		return nil, err
	}
	return reloaded, nil
}

// CreateDocument creates a new document inside a user-owned collection.
func (s *Service) CreateDocument(collectionID, userID uuid.UUID, req CreateDocumentRequest) (*models.Document, error) {
	ctx := context.Background()
	collection, err := s.findOwnedCollection(ctx, collectionID, userID)
	if err != nil {
		return nil, err
	}

	var parentID *uuid.UUID
	if req.ParentID != nil && *req.ParentID != "" {
		parsed, err := uuid.Parse(*req.ParentID)
		if err != nil {
			return nil, ErrInvalidParent
		}
		if _, err := s.repo.FindDocumentByIDInCollection(ctx, parsed, collection.ID); err != nil {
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
		OwnerID:      userID,
		Visibility:   models.DocumentVisibilityPrivate,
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

	if err := s.repo.CreateDocument(ctx, &doc); err != nil {
		return nil, err
	}
	s.enqueueParadigmExtractionBestEffort(doc.ID, doc.Markdown, doc.Content)
	doc.HasUnpublishedChanges = true
	return &doc, nil
}

func (s *Service) enqueueParadigmExtractionBestEffort(id uuid.UUID, markdown, content string) {
	if s.paradigmExtractionEnqueuer == nil || !paradigmextraction.DocumentContentEligible(markdown, content) {
		return
	}
	if err := s.paradigmExtractionEnqueuer.Enqueue(context.Background(), models.ParadigmAssetKindDocument, id); err != nil {
		slog.Warn("enqueue paradigm extraction failed", "asset_kind", models.ParadigmAssetKindDocument, "asset_id", id, "error", err)
	}
}

// GetDocument fetches a live document for owners/collaborators. Other callers
// can read only the published revision snapshot, if one exists.
func (s *Service) GetDocument(documentID, userID uuid.UUID) (*models.Document, error) {
	ctx := context.Background()
	doc, err := s.findReadableDocument(ctx, documentID, userID)
	if err == nil {
		if err := s.applyDocumentPublishStateToDocument(ctx, doc); err != nil {
			return nil, err
		}
		return doc, nil
	}
	if !errors.Is(err, ErrDocumentNotFound) {
		return nil, err
	}
	return s.findPublishedDocumentForPublic(ctx, documentID)
}

// SetDocumentTemplateBinding binds a document to a visible template version,
// or clears the forward-looking binding when template_version_id is omitted.
func (s *Service) SetDocumentTemplateBinding(documentID, userID uuid.UUID, req DocumentTemplateBindingRequest) (*DocumentTemplateBindingResponse, error) {
	ctx := context.Background()
	doc, err := s.findOwnedDocument(ctx, documentID, userID)
	if err != nil {
		return nil, err
	}

	if req.TemplateVersionID == nil || strings.TrimSpace(*req.TemplateVersionID) == "" {
		if err := s.repo.UpdateDocumentFields(ctx, doc.ID, map[string]interface{}{"bound_template_version_id": nil}); err != nil {
			return nil, err
		}
		return unboundTemplateBindingResponse(), nil
	}

	versionID, err := uuid.Parse(strings.TrimSpace(*req.TemplateVersionID))
	if err != nil {
		return nil, ErrInvalidArgument
	}
	if _, _, err := s.findVisibleTemplateVersion(ctx, userID, versionID); err != nil {
		return nil, err
	}

	if err := s.repo.UpdateDocumentFields(ctx, doc.ID, map[string]interface{}{"bound_template_version_id": versionID}); err != nil {
		return nil, err
	}
	return s.GetDocumentTemplateBinding(documentID, userID)
}

// GetDocumentTemplateBinding returns the bound writing paradigm and drift state.
func (s *Service) GetDocumentTemplateBinding(documentID, userID uuid.UUID) (*DocumentTemplateBindingResponse, error) {
	ctx := context.Background()
	doc, err := s.findOwnedDocument(ctx, documentID, userID)
	if err != nil {
		return nil, err
	}
	if doc.BoundTemplateVersionID == nil {
		return unboundTemplateBindingResponse(), nil
	}

	template, version, err := s.findVisibleTemplateVersion(ctx, userID, *doc.BoundTemplateVersionID)
	if err != nil {
		return nil, err
	}
	return s.templateBindingResponse(ctx, template, version)
}

// UpgradeDocumentTemplateBinding moves the binding to the template's latest
// default version. It intentionally does not create or mutate revisions.
func (s *Service) UpgradeDocumentTemplateBinding(documentID, userID uuid.UUID) (*DocumentTemplateBindingResponse, error) {
	ctx := context.Background()
	doc, err := s.findOwnedDocument(ctx, documentID, userID)
	if err != nil {
		return nil, err
	}
	if doc.BoundTemplateVersionID == nil {
		return nil, ErrDocumentTemplateNotBound
	}

	template, _, err := s.findVisibleTemplateVersion(ctx, userID, *doc.BoundTemplateVersionID)
	if err != nil {
		return nil, err
	}
	if template.DefaultVersionID == nil {
		return nil, ErrTemplateDefaultVersionMissing
	}
	latest, err := s.findTemplateVersion(ctx, template.ID, *template.DefaultVersionID)
	if err != nil {
		if errors.Is(err, ErrTemplateVersionNotFound) {
			return nil, ErrTemplateDefaultVersionMissing
		}
		return nil, err
	}

	if err := s.repo.UpdateDocumentFields(ctx, doc.ID, map[string]interface{}{"bound_template_version_id": latest.ID}); err != nil {
		return nil, err
	}
	return s.templateBindingResponse(ctx, template, latest)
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
	dbCtx := context.Background()
	doc, err := s.findOwnedDocument(dbCtx, documentID, userID)
	if err != nil {
		return nil, err
	}

	// Resolve the document-extraction skill from the unified `skills` table.
	// task 202605200632-unify-skill-set: doc-extraction workflows are now
	// target_type=document skills; the prompt comes from skill.Prompt.
	skill, err := s.repo.FindSkillBySlug(dbCtx, extractionType, models.SkillTargetDocument)
	if err != nil {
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

	// 原子 key-level 合并：用 Postgres jsonb `||` 只覆写本 extractionType 键，避免与并发写
	// attachments 的路径（如文档 AI 摘要 writeDocumentSummary）read-modify-write 互相覆盖
	// （见 ADR 0010 并发约束）。
	patch, err := json.Marshal(map[string]string{extractionType: content})
	if err != nil {
		return nil, err
	}
	if err := s.repo.PatchDocumentAttachments(dbCtx, doc.ID, string(patch)); err != nil {
		return nil, err
	}

	// 回读合并后的 attachments 供返回值展示（避免本地拼接与 DB 真值漂移）；回读失败不影响已落库的抽取。
	if attachments, err := s.repo.FindDocumentAttachments(dbCtx, doc.ID); err == nil {
		doc.Attachments = attachments
	}
	// 补 published 快照状态（has_unpublished_changes 等 owner 信号）。
	if err := s.applyDocumentPublishStateToDocument(dbCtx, doc); err != nil {
		return nil, err
	}
	return doc, nil
}

// ListExtractionWorkflows returns the inventory of doc-analysis agents
// for display in the agent workbench. The list is hardcoded to mirror
// the actual implementations in extractionSystemPrompt + RunExtraction.
func (s *Service) ListExtractionWorkflows() []ExtractionWorkflowInfo {
	ctx := context.Background()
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
	skills, _ := s.repo.ListSkillsByTargetTypeAndStatus(ctx, models.SkillTargetDocument, models.SkillStatusActive)

	out := make([]ExtractionWorkflowInfo, 0, len(skills))
	for i := range skills {
		sk := &skills[i]
		switch sk.Slug {
		case ExtractionStructure, ExtractionFormat, ExtractionReasoning:
		default:
			continue
		}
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
	ctx := context.Background()
	doc, err := s.findOwnedDocument(ctx, documentID, userID)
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
		if err := s.repo.UpdateDocumentFields(ctx, doc.ID, updates); err != nil {
			return nil, err
		}
	}

	reloaded, err := s.repo.FindDocumentByID(ctx, doc.ID)
	if err != nil {
		return nil, err
	}
	doc = reloaded
	if req.Markdown != nil || req.Content != nil {
		s.enqueueParadigmExtractionBestEffort(doc.ID, doc.Markdown, doc.Content)
	}

	// 双向绑定回写：本文档由 codeset space 文件接入（source_space_item_id 非空）
	// 且本次改了 markdown → 把新内容回写成 space 文件的新 revision。
	// best-effort：失败仅告警不阻断保存（最终靠打开刷新/下次保存收敛）。
	if req.Markdown != nil && doc.SourceSpaceItemID != nil && s.spaceWriteBacker != nil {
		if err := s.spaceWriteBacker.WriteBackDocumentMarkdown(
			context.Background(), *doc.SourceSpaceItemID, userID, doc.Markdown, "来自 Document 编辑回写",
		); err != nil {
			slog.Warn("two-way binding: document→space writeback failed",
				"document_id", doc.ID, "space_item_id", *doc.SourceSpaceItemID, "error", err)
		}
	}

	if err := s.applyDocumentPublishStateToDocument(ctx, doc); err != nil {
		return nil, err
	}
	return doc, nil
}

// DeleteDocument deletes a user-owned document.
func (s *Service) DeleteDocument(documentID, userID uuid.UUID) error {
	ctx := context.Background()
	doc, err := s.findOwnedDocument(ctx, documentID, userID)
	if err != nil {
		return err
	}
	return s.repo.DeleteDocumentByID(ctx, doc.ID)
}

func (s *Service) findOwnedCollection(ctx context.Context, collectionID, userID uuid.UUID) (*models.DocumentCollection, error) {
	collection, err := s.repo.FindOwnedCollection(ctx, collectionID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrCollectionNotFound
		}
		return nil, err
	}
	return collection, nil
}

func (s *Service) findOwnedDocument(ctx context.Context, documentID, userID uuid.UUID) (*models.Document, error) {
	doc, err := s.repo.FindOwnedDocument(ctx, documentID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return doc, nil
}

func (s *Service) findReadableDocument(ctx context.Context, documentID, userID uuid.UUID) (*models.Document, error) {
	doc, err := s.repo.FindReadableDocument(ctx, documentID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return doc, nil
}

func (s *Service) findPublishedDocumentForPublic(ctx context.Context, documentID uuid.UUID) (*models.Document, error) {
	doc, err := s.repo.FindPublishedDocumentPublic(ctx, documentID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	rows := []models.Document{*doc}
	if err := s.applyPublishedSnapshotsForPublic(ctx, rows); err != nil {
		return nil, err
	}
	return &rows[0], nil
}

func (s *Service) applyDocumentPublishStateToDocument(ctx context.Context, doc *models.Document) error {
	if doc == nil {
		return nil
	}
	rows := []models.Document{*doc}
	if err := s.applyDocumentPublishState(ctx, rows); err != nil {
		return err
	}
	*doc = rows[0]
	return nil
}

func (s *Service) applyDocumentPublishState(ctx context.Context, rows []models.Document) error {
	revisions, err := s.loadPublishedRevisions(ctx, rows)
	if err != nil {
		return err
	}
	for i := range rows {
		row := &rows[i]
		if row.PublishedRevisionID == nil {
			row.HasUnpublishedChanges = true
			continue
		}
		revision, ok := revisions[*row.PublishedRevisionID]
		if !ok {
			return errors.New("published document revision not found")
		}
		row.HasUnpublishedChanges = revision.MarkdownSnapshot != row.Markdown
	}
	return nil
}

func (s *Service) applyPublishedSnapshotsForPublic(ctx context.Context, rows []models.Document) error {
	revisions, err := s.loadPublishedRevisions(ctx, rows)
	if err != nil {
		return err
	}
	for i := range rows {
		row := &rows[i]
		if row.PublishedRevisionID == nil {
			return errors.New("published document revision missing")
		}
		revision, ok := revisions[*row.PublishedRevisionID]
		if !ok {
			return errors.New("published document revision not found")
		}
		// has_unpublished_changes 是 owner-only 信号——公共读者不应得知作者有未发布草稿，
		// 故公共快照视图恒为 false（owner/collaborator 视图见 applyDocumentPublishState）。
		row.HasUnpublishedChanges = false
		row.Markdown = revision.MarkdownSnapshot
		row.Content = normalizeContent([]byte(revision.ContentSnapshot))
		row.WordCount = computeWordCount(revision.MarkdownSnapshot)
	}
	return nil
}

func (s *Service) loadPublishedRevisions(ctx context.Context, rows []models.Document) (map[uuid.UUID]models.DocumentRevision, error) {
	ids := make([]uuid.UUID, 0)
	seen := map[uuid.UUID]struct{}{}
	for i := range rows {
		if rows[i].PublishedRevisionID == nil {
			continue
		}
		id := *rows[i].PublishedRevisionID
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		ids = append(ids, id)
	}
	if len(ids) == 0 {
		return map[uuid.UUID]models.DocumentRevision{}, nil
	}

	revisions, err := s.repo.FindRevisionsByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	byID := make(map[uuid.UUID]models.DocumentRevision, len(revisions))
	for i := range revisions {
		revision := revisions[i]
		byID[revision.ID] = revision
	}
	return byID, nil
}

func (s *Service) findVisibleTemplateVersion(ctx context.Context, userID, versionID uuid.UUID) (*models.DocumentTemplate, *models.DocumentTemplateVersion, error) {
	version, err := s.repo.FindActiveTemplateVersion(ctx, versionID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, ErrTemplateVersionNotFound
		}
		return nil, nil, err
	}

	template, err := s.repo.FindVisibleTemplate(ctx, version.TemplateID, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, ErrTemplateVersionNotFound
		}
		return nil, nil, err
	}
	return template, version, nil
}

func (s *Service) findTemplateVersion(ctx context.Context, templateID, versionID uuid.UUID) (*models.DocumentTemplateVersion, error) {
	version, err := s.repo.FindTemplateVersionByTemplate(ctx, templateID, versionID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTemplateVersionNotFound
		}
		return nil, err
	}
	return version, nil
}

func (s *Service) templateBindingResponse(ctx context.Context, template *models.DocumentTemplate, version *models.DocumentTemplateVersion) (*DocumentTemplateBindingResponse, error) {
	normalized, err := paradigm.Normalize(version.SchemaVersion, version.ParadigmJSON, version.BodyMarkdown)
	if err != nil {
		return nil, err
	}
	paradigmRaw, err := json.Marshal(normalized)
	if err != nil {
		return nil, err
	}

	boundVersionID := version.ID.String()
	versionNo := version.VersionNo
	schemaVersion := version.SchemaVersion
	response := &DocumentTemplateBindingResponse{
		Bound:                  true,
		BoundTemplateVersionID: &boundVersionID,
		Template: &BoundTemplateSummary{
			ID:   template.ID.String(),
			Name: template.Name,
			Slug: template.Slug,
		},
		VersionNo:     &versionNo,
		Paradigm:      json.RawMessage(paradigmRaw),
		SchemaVersion: &schemaVersion,
		IsOutdated:    true,
	}
	if template.DefaultVersionID != nil {
		latestVersionID := template.DefaultVersionID.String()
		response.LatestVersionID = &latestVersionID
		response.IsOutdated = version.ID != *template.DefaultVersionID
		if latestVersion, err := s.findTemplateVersion(ctx, template.ID, *template.DefaultVersionID); err == nil {
			latestVersionNo := latestVersion.VersionNo
			response.LatestVersionNo = &latestVersionNo
		} else if !errors.Is(err, ErrTemplateVersionNotFound) {
			return nil, err
		}
	}
	return response, nil
}

func unboundTemplateBindingResponse() *DocumentTemplateBindingResponse {
	return &DocumentTemplateBindingResponse{Bound: false}
}

// resolveUniqueSlug returns a slug that does not collide with existing rows,
// retrying with numeric suffixes until a free slot is found.
func (s *Service) resolveUniqueSlug(ctx context.Context, ownerID uuid.UUID, baseSlug string) (string, error) {
	candidate := baseSlug
	for i := 2; i < 100; i++ {
		count, err := s.repo.CountCollectionsBySlug(ctx, ownerID, candidate)
		if err != nil {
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
