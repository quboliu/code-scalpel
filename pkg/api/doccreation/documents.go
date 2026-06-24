package doccreation

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

const (
	// CreationDraftsCollectionSlug is the per-user system collection that keeps
	// Workbench Doc drafts separate from the published document/template pools.
	CreationDraftsCollectionSlug = models.CreationDraftsCollectionSlug
)

// EnsureCreationDraftsCollection returns the user's reserved draft collection.
func (s *Service) EnsureCreationDraftsCollection(userID uuid.UUID) (*models.DocumentCollection, error) {
	return s.ensureCreationDraftsCollection(s.db, userID)
}

func (s *Service) ensureCreationDraftsCollection(db *gorm.DB, userID uuid.UUID) (*models.DocumentCollection, error) {
	var existing models.DocumentCollection
	err := db.Scopes(assets.Scope("").Own(userID).Gorm()).
		Where("slug = ?", CreationDraftsCollectionSlug).
		First(&existing).Error
	if err == nil {
		return &existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	collection := models.DocumentCollection{
		OwnerID:     userID,
		Name:        "创作草稿",
		Slug:        CreationDraftsCollectionSlug,
		Icon:        "✍️",
		Description: "Workbench Doc 创作模式的草稿集合",
	}
	if err := db.Create(&collection).Error; err != nil {
		var retry models.DocumentCollection
		if ferr := db.Scopes(assets.Scope("").Own(userID).Gorm()).
			Where("slug = ?", CreationDraftsCollectionSlug).
			First(&retry).Error; ferr == nil {
			return &retry, nil
		}
		return nil, err
	}
	return &collection, nil
}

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

// RestoreDraftToRevision restores a draft document content to a historical revision.
func (s *Service) RestoreDraftToRevision(userID, documentID, revisionID uuid.UUID) (*models.Document, *models.DocumentRevision, error) {
	var doc *models.Document
	var restoredRevision *models.DocumentRevision

	err := s.db.Transaction(func(tx *gorm.DB) error {
		revision, targetDoc, err := s.findOwnedRevisionWithDB(tx, userID, revisionID)
		if err != nil {
			return err
		}
		if targetDoc.ID != documentID {
			return ErrRevisionNotFound
		}

		doc = targetDoc
		restoredRevision = &models.DocumentRevision{
			DocumentID:                doc.ID,
			ParentRevisionID:          doc.CurrentRevisionID,
			MarkdownSnapshot:          revision.MarkdownSnapshot,
			ContentSnapshot:           revision.ContentSnapshot,
			PatchJSON:                 "{}",
			ProposalID:                nil,
			DocumentTemplateVersionID: revision.DocumentTemplateVersionID,
			SourceProjectIDs:          revision.SourceProjectIDs,
			DiagramUsages:             revision.DiagramUsages,
			ChangeKind:                models.DocumentRevisionChangeRestore,
			ApplyMode:                 models.DocumentApplyModeConfirm,
			Summary:                   "恢复到历史版本",
			CreatedBy:                 userID,
		}

		if err := tx.Model(doc).Updates(map[string]any{
			"markdown":   revision.MarkdownSnapshot,
			"content":    revision.ContentSnapshot,
			"word_count": computeWordCount(revision.MarkdownSnapshot),
		}).Error; err != nil {
			return err
		}

		if err := tx.Create(restoredRevision).Error; err != nil {
			return err
		}
		if err := tx.Model(doc).Update("current_revision_id", restoredRevision.ID).Error; err != nil {
			return err
		}

		restoredRevision.DocumentID = doc.ID
		return tx.First(doc, "id = ?", doc.ID).Error
	})
	if err != nil {
		return nil, nil, err
	}
	if restoredRevision == nil {
		return nil, nil, ErrRevisionNotFound
	}
	return doc, restoredRevision, nil
}

// ForkDraftFromRevision creates a new draft document from a historical revision.
func (s *Service) ForkDraftFromRevision(userID, documentID, revisionID uuid.UUID, title string) (*models.Document, *models.DocumentRevision, error) {
	var doc models.Document
	var revision *models.DocumentRevision

	err := s.db.Transaction(func(tx *gorm.DB) error {
		sourceRevision, sourceDoc, err := s.findOwnedRevisionWithDB(tx, userID, revisionID)
		if err != nil {
			return err
		}
		if sourceDoc.ID != documentID {
			return ErrRevisionNotFound
		}

		collection, err := s.ensureCreationDraftsCollection(tx, userID)
		if err != nil {
			return err
		}

		cleanTitle := strings.TrimSpace(title)
		if cleanTitle == "" {
			cleanTitle = sourceDoc.Title
		}
		doc = models.Document{
			CollectionID:        collection.ID,
			OwnerID:             userID,
			Visibility:          models.DocumentVisibilityPrivate,
			Title:               truncateString(cleanTitle, 512),
			Tags:                sourceDoc.Tags,
			Content:             sourceRevision.ContentSnapshot,
			Markdown:            sourceRevision.MarkdownSnapshot,
			Attachments:         "{}",
			ForkedFromID:        &sourceDoc.ID,
			ForkedFromVersionID: &sourceRevision.ID,
			WordCount:           computeWordCount(sourceRevision.MarkdownSnapshot),
			CreatedBy:           userID,
		}
		if err := tx.Create(&doc).Error; err != nil {
			return err
		}

		revision = &models.DocumentRevision{
			DocumentID:                doc.ID,
			MarkdownSnapshot:          sourceRevision.MarkdownSnapshot,
			ContentSnapshot:           sourceRevision.ContentSnapshot,
			PatchJSON:                 "{}",
			ProposalID:                nil,
			DocumentTemplateVersionID: sourceRevision.DocumentTemplateVersionID,
			SourceProjectIDs:          sourceRevision.SourceProjectIDs,
			DiagramUsages:             sourceRevision.DiagramUsages,
			ChangeKind:                models.DocumentRevisionChangeInitial,
			ApplyMode:                 models.DocumentApplyModeConfirm,
			Summary:                   "从历史版本创建草稿",
			CreatedBy:                 userID,
		}
		if err := tx.Create(revision).Error; err != nil {
			return err
		}
		if err := tx.Model(&doc).Update("current_revision_id", revision.ID).Error; err != nil {
			return err
		}
		doc.CurrentRevisionID = &revision.ID
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return &doc, revision, nil
}

func (s *Service) PublishDraftToSpace(ctx context.Context, userID, documentID uuid.UUID, req PublishDraftRequest) (*models.Document, *models.DocumentRevision, *models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	if s.spacePublisher == nil {
		return nil, nil, nil, nil, ErrSpacePublishUnavailable
	}
	projectID, err := uuid.Parse(strings.TrimSpace(req.ProjectID))
	if err != nil {
		return nil, nil, nil, nil, ErrInvalidRequest
	}

	doc, err := s.findOwnedDocument(userID, documentID)
	if err != nil {
		return nil, nil, nil, nil, err
	}

	var revision *models.DocumentRevision
	if req.RevisionID != nil && strings.TrimSpace(*req.RevisionID) != "" {
		revisionID, err := uuid.Parse(strings.TrimSpace(*req.RevisionID))
		if err != nil {
			return nil, nil, nil, nil, ErrInvalidRequest
		}
		foundRevision, revisionDoc, err := s.findOwnedRevisionWithDB(s.db, userID, revisionID)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		if revisionDoc.ID != doc.ID {
			return nil, nil, nil, nil, ErrRevisionNotFound
		}
		revision = foundRevision
	} else {
		revision, err = s.findCurrentRevision(doc)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		if revision == nil {
			return nil, nil, nil, nil, ErrRevisionNotFound
		}
	}

	var proposal *models.DocumentChangeProposal
	if req.ProposalID != nil && strings.TrimSpace(*req.ProposalID) != "" {
		proposalID, err := uuid.Parse(strings.TrimSpace(*req.ProposalID))
		if err != nil {
			return nil, nil, nil, nil, ErrInvalidRequest
		}
		proposal, err = s.findOwnedProposal(userID, proposalID)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		if proposal.DocumentID != doc.ID {
			return nil, nil, nil, nil, ErrProposalNotFound
		}
	} else if revision.ProposalID != nil {
		proposal, _ = s.findOwnedProposal(userID, *revision.ProposalID)
	}

	var sourceSessionID *uuid.UUID
	if proposal != nil && proposal.SessionID != nil {
		sourceSessionID = proposal.SessionID
	} else if revision.SessionID != nil {
		sourceSessionID = revision.SessionID
	}

	targetPath := strings.TrimSpace(req.Path)
	if targetPath == "" {
		targetPath = defaultSpacePathForDocument(doc.Title)
	}
	visibility := req.Visibility
	if visibility == "" {
		visibility = models.SpaceVisibilityProject
	}

	metadata := map[string]any{
		"source":               "workbench_doc",
		"document_id":          doc.ID.String(),
		"document_revision_id": revision.ID.String(),
		"published_at":         time.Now().UTC().Format(time.RFC3339),
	}
	if proposal != nil {
		metadata["proposal_id"] = proposal.ID.String()
	}
	if sourceSessionID != nil {
		metadata["agent_session_id"] = sourceSessionID.String()
	}

	item, spaceRevision, err := s.spacePublisher.PublishGeneratedMarkdown(ctx, projectID, userID, PublishGeneratedMarkdownRequest{
		Path:            targetPath,
		Content:         revision.MarkdownSnapshot,
		Visibility:      visibility,
		ChangeSummary:   "从 Workbench Doc 发布：" + doc.Title,
		Overwrite:       req.Overwrite,
		SourceSessionID: sourceSessionID,
		Metadata:        metadata,
	})
	if err != nil {
		return nil, nil, nil, nil, err
	}
	return doc, revision, item, spaceRevision, nil
}

// ListRevisions lists all revisions for an owned document.
func (s *Service) ListRevisions(userID, documentID uuid.UUID) ([]models.DocumentRevision, int64, error) {
	doc, err := s.findOwnedDocument(userID, documentID)
	if err != nil {
		return nil, 0, err
	}

	var revisions []models.DocumentRevision
	if err := s.db.Where("document_id = ?", doc.ID).Order("created_at DESC").Find(&revisions).Error; err != nil {
		return nil, 0, err
	}
	return revisions, int64(len(revisions)), nil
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

func (s *Service) findOwnedDocument(userID, documentID uuid.UUID) (*models.Document, error) {
	return s.findOwnedDocumentWithDB(s.db, userID, documentID)
}

func (s *Service) findOwnedDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	err := db.Where("id = ?", documentID).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		First(&doc).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return &doc, nil
}

func (s *Service) findReadableDocument(userID, documentID uuid.UUID) (*models.Document, error) {
	return s.findReadableDocumentWithDB(s.db, userID, documentID)
}

func (s *Service) findReadableDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	err := db.Table("documents").
		Select("documents.*").
		Joins("LEFT JOIN document_collaborators dco ON dco.document_id = documents.id AND dco.user_id = ?", userID).
		Where("documents.id = ? AND (documents.owner_id = ? OR dco.user_id IS NOT NULL)", documentID, userID).
		First(&doc).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return &doc, nil
}

func (s *Service) findEditableDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	if doc, err := s.findOwnedDocumentWithDB(db, userID, documentID); err == nil {
		return doc, nil
	} else if !errors.Is(err, ErrDocumentNotFound) {
		return nil, err
	}

	var role string
	err := db.Model(&models.DocumentCollaborator{}).
		Select("role").
		Where("document_id = ? AND user_id = ?", documentID, userID).
		Scan(&role).Error
	if err != nil {
		return nil, err
	}
	if role != models.DocumentCollaboratorEditor && role != models.DocumentCollaboratorOwner {
		return nil, ErrForbidden
	}
	return s.findReadableDocumentWithDB(db, userID, documentID)
}

func (s *Service) findCurrentRevision(doc *models.Document) (*models.DocumentRevision, error) {
	return s.findCurrentRevisionWithDB(s.db, doc)
}

func (s *Service) findCurrentRevisionWithDB(db *gorm.DB, doc *models.Document) (*models.DocumentRevision, error) {
	if doc == nil || doc.CurrentRevisionID == nil {
		return nil, nil
	}
	var revision models.DocumentRevision
	err := db.Where("id = ? AND document_id = ?", *doc.CurrentRevisionID, doc.ID).First(&revision).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &revision, nil
}

func (s *Service) findOwnedRevisionWithDB(db *gorm.DB, userID, revisionID uuid.UUID) (*models.DocumentRevision, *models.Document, error) {
	var revision models.DocumentRevision
	err := db.First(&revision, "id = ?", revisionID).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, ErrRevisionNotFound
		}
		return nil, nil, err
	}

	document, err := s.findOwnedDocumentWithDB(db, userID, revision.DocumentID)
	if err != nil {
		return nil, nil, err
	}
	return &revision, document, nil
}
