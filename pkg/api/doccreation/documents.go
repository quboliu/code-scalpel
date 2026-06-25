package doccreation

import (
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CreateDocument creates a new draft document and its initial revision.
func (s *Service) CreateDocument(userID uuid.UUID, req CreateDocumentRequest) (*models.Document, *models.DocumentRevision, error) {
	var doc models.Document
	var revision models.DocumentRevision

	err := s.db.Transaction(func(tx *gorm.DB) error {
		collection, err := s.ensureCreationDraftsCollection(tx, userID)
		if err != nil {
			return err
		}

		title := strings.TrimSpace(req.Title)
		if title == "" {
			title = "无标题文档"
		}
		markdown := req.Markdown
		content, err := normalizeJSON(req.Content, "{}")
		if err != nil {
			return ErrInvalidRequest
		}

		doc = models.Document{
			CollectionID: collection.ID,
			OwnerID:      userID,
			Visibility:   models.DocumentVisibilityPrivate,
			Title:        truncateString(title, 512),
			Tags:         normalizeTags(req.Tags),
			Content:      content,
			Markdown:     markdown,
			Attachments:  "{}",
			WordCount:    computeWordCount(markdown),
			CreatedBy:    userID,
		}
		if err := tx.Create(&doc).Error; err != nil {
			return err
		}

		revision = models.DocumentRevision{
			DocumentID:       doc.ID,
			MarkdownSnapshot: markdown,
			ContentSnapshot:  content,
			PatchJSON:        "{}",
			SourceProjectIDs: "[]",
			DiagramUsages:    "[]",
			ChangeKind:       models.DocumentRevisionChangeInitial,
			ApplyMode:        models.DocumentApplyModeConfirm,
			Summary:          "创建文档",
			CreatedBy:        userID,
		}
		if err := tx.Create(&revision).Error; err != nil {
			return err
		}
		return tx.Model(&doc).Update("current_revision_id", revision.ID).Error
	})
	if err != nil {
		return nil, nil, err
	}

	doc.CurrentRevisionID = &revision.ID
	// 后台异步生成 AI 摘要（保存不被阻塞，见 ADR 0010）。
	s.maybeRefreshDocumentSummary(&doc)
	return &doc, &revision, nil
}

// ListDocuments lists owned creation drafts plus drafts shared through
// document_collaborators.
func (s *Service) ListDocuments(userID uuid.UUID) ([]models.Document, int64, error) {
	collection, err := s.EnsureCreationDraftsCollection(userID)
	if err != nil {
		return nil, 0, err
	}

	var docs []models.Document
	if err := s.db.Table("documents").
		Select("DISTINCT documents.*").
		Joins("LEFT JOIN document_collaborators dco ON dco.document_id = documents.id AND dco.user_id = ?", userID).
		Where("documents.is_archived = false AND (documents.collection_id = ? OR dco.user_id IS NOT NULL)", collection.ID).
		Order("is_pinned DESC, updated_at DESC, created_at DESC").
		Find(&docs).Error; err != nil {
		return nil, 0, err
	}
	return docs, int64(len(docs)), nil
}

// GetDocument returns an owned document and its current revision when present.
func (s *Service) GetDocument(userID, documentID uuid.UUID) (*models.Document, *models.DocumentRevision, error) {
	doc, err := s.findReadableDocument(userID, documentID)
	if err != nil {
		return nil, nil, err
	}
	revision, err := s.findCurrentRevision(doc)
	if err != nil {
		return nil, nil, err
	}
	// 预览懒触发：存量文档无摘要时后台补齐（gate 内做哈希/缺失判定，见 ADR 0010）。
	s.maybeRefreshDocumentSummary(doc)
	return doc, revision, nil
}

// UpdateDocument applies a manual edit and creates a revision when the body changed.
func (s *Service) UpdateDocument(userID, documentID uuid.UUID, req UpdateDocumentRequest) (*models.Document, *models.DocumentRevision, error) {
	var doc *models.Document
	var revision *models.DocumentRevision

	err := s.db.Transaction(func(tx *gorm.DB) error {
		found, err := s.findEditableDocumentWithDB(tx, userID, documentID)
		if err != nil {
			return err
		}
		doc = found

		nextTitle := doc.Title
		if req.Title != nil {
			nextTitle = truncateString(strings.TrimSpace(*req.Title), 512)
			if nextTitle == "" {
				return ErrInvalidRequest
			}
		}
		nextMarkdown := doc.Markdown
		bodyChanged := false
		if req.Markdown != nil {
			nextMarkdown = *req.Markdown
			bodyChanged = true
		}
		nextContent := doc.Content
		if req.Content != nil {
			normalized, err := normalizeJSON(*req.Content, "{}")
			if err != nil {
				return ErrInvalidRequest
			}
			nextContent = normalized
			bodyChanged = true
		}

		updates := map[string]any{"title": nextTitle}
		if bodyChanged {
			updates["markdown"] = nextMarkdown
			updates["content"] = nextContent
			updates["word_count"] = computeWordCount(nextMarkdown)
		}
		if err := tx.Model(doc).Updates(updates).Error; err != nil {
			return err
		}

		if bodyChanged {
			summary := "手动编辑"
			if req.Summary != nil && strings.TrimSpace(*req.Summary) != "" {
				summary = strings.TrimSpace(*req.Summary)
			}
			rev := models.DocumentRevision{
				DocumentID:       doc.ID,
				ParentRevisionID: doc.CurrentRevisionID,
				MarkdownSnapshot: nextMarkdown,
				ContentSnapshot:  nextContent,
				PatchJSON:        "{}",
				SourceProjectIDs: "[]",
				DiagramUsages:    "[]",
				ChangeKind:       models.DocumentRevisionChangeManual,
				ApplyMode:        models.DocumentApplyModeConfirm,
				Summary:          summary,
				CreatedBy:        userID,
			}
			if err := tx.Create(&rev).Error; err != nil {
				return err
			}
			if err := tx.Model(doc).Update("current_revision_id", rev.ID).Error; err != nil {
				return err
			}
			revision = &rev
		}

		return tx.First(doc, "id = ?", doc.ID).Error
	})
	if err != nil {
		return nil, nil, err
	}
	if revision == nil {
		revision, err = s.findCurrentRevision(doc)
		if err != nil {
			return nil, nil, err
		}
	}
	// markdown 变化时后台重生成 AI 摘要（gate 内哈希门控，改标题不触发）。
	s.maybeRefreshDocumentSummary(doc)
	return doc, revision, nil
}

func (s *Service) createDocumentInTx(tx *gorm.DB, userID uuid.UUID, req CreateDocumentRequest) (*models.Document, *models.DocumentRevision, error) {
	collection, err := s.ensureCreationDraftsCollection(tx, userID)
	if err != nil {
		return nil, nil, err
	}

	title := strings.TrimSpace(req.Title)
	if title == "" {
		title = "无标题文档"
	}
	content, err := normalizeJSON(req.Content, "{}")
	if err != nil {
		return nil, nil, ErrInvalidRequest
	}
	doc := models.Document{
		CollectionID: collection.ID,
		OwnerID:      userID,
		Visibility:   models.DocumentVisibilityPrivate,
		Title:        truncateString(title, 512),
		Tags:         normalizeTags(req.Tags),
		Content:      content,
		Markdown:     req.Markdown,
		Attachments:  "{}",
		WordCount:    computeWordCount(req.Markdown),
		CreatedBy:    userID,
	}
	if err := tx.Create(&doc).Error; err != nil {
		return nil, nil, err
	}
	revision := models.DocumentRevision{
		DocumentID:       doc.ID,
		MarkdownSnapshot: doc.Markdown,
		ContentSnapshot:  doc.Content,
		PatchJSON:        "{}",
		SourceProjectIDs: "[]",
		DiagramUsages:    "[]",
		ChangeKind:       models.DocumentRevisionChangeInitial,
		ApplyMode:        models.DocumentApplyModeConfirm,
		Summary:          "创建文档",
		CreatedBy:        userID,
	}
	if err := tx.Create(&revision).Error; err != nil {
		return nil, nil, err
	}
	if err := tx.Model(&doc).Update("current_revision_id", revision.ID).Error; err != nil {
		return nil, nil, err
	}
	doc.CurrentRevisionID = &revision.ID
	return &doc, &revision, nil
}
