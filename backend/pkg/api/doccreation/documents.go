package doccreation

import (
	"context"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CreateDocument creates a new draft document and its initial revision.
func (s *Service) CreateDocument(userID uuid.UUID, req CreateDocumentRequest) (*models.Document, *models.DocumentRevision, error) {
	var doc *models.Document
	var revision *models.DocumentRevision

	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		created, initialRevision, err := s.createDocumentWithRepo(tx, userID, req)
		if err != nil {
			return err
		}
		doc = created
		revision = initialRevision
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	s.enqueueParadigmExtractionBestEffort(doc.ID, doc.Markdown, doc.Content)

	// 后台异步生成 AI 摘要（保存不被阻塞，见 ADR 0010）。
	s.maybeRefreshDocumentSummary(doc)
	return doc, revision, nil
}

// ListDocuments lists owned creation drafts plus drafts shared through
// document_collaborators.
func (s *Service) ListDocuments(userID uuid.UUID) ([]models.Document, int64, error) {
	collection, err := s.EnsureCreationDraftsCollection(userID)
	if err != nil {
		return nil, 0, err
	}

	docs, err := s.repo.ListOwnedOrSharedDrafts(context.Background(), collection.ID, userID)
	if err != nil {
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

	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		found, err := s.findEditableDocumentWithRepo(tx, userID, documentID)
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

		if !bodyChanged {
			if err := tx.UpdateDocumentFields(context.Background(), doc.ID, updates); err != nil {
				return err
			}
		} else {
			summary := "手动编辑"
			if req.Summary != nil && strings.TrimSpace(*req.Summary) != "" {
				summary = strings.TrimSpace(*req.Summary)
			}
			revisionBody := documentRevisionBodyWithContent(nextMarkdown, nextContent)
			revisionDraft := currentRevisionDraftFromBody(revisionBody, models.DocumentRevision{
				DocumentID: doc.ID,
				ChangeKind: models.DocumentRevisionChangeManual,
				Summary:    summary,
				CreatedBy:  userID,
			}, updates)
			rev, err := s.createCurrentRevisionWithRepo(tx, doc, revisionDraft)
			if err != nil {
				return err
			}
			revision = rev
		}

		reloaded, err := tx.FindDocumentByID(context.Background(), doc.ID)
		if err != nil {
			return err
		}
		*doc = *reloaded
		return nil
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
	if req.Markdown != nil || req.Content != nil {
		s.enqueueParadigmExtractionBestEffort(doc.ID, doc.Markdown, doc.Content)
	}
	// markdown 变化时后台重生成 AI 摘要（gate 内哈希门控，改标题不触发）。
	s.maybeRefreshDocumentSummary(doc)
	return doc, revision, nil
}

func (s *Service) createDocumentWithRepo(repo Repository, userID uuid.UUID, req CreateDocumentRequest) (*models.Document, *models.DocumentRevision, error) {
	collection, err := s.ensureCreationDraftsCollectionWithRepo(repo, userID)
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
	if err := repo.CreateDocument(context.Background(), &doc); err != nil {
		return nil, nil, err
	}
	revisionBody := documentRevisionBodyWithContent(doc.Markdown, doc.Content)
	revisionDraft := currentRevisionDraftFromBody(revisionBody, models.DocumentRevision{
		DocumentID: doc.ID,
		ChangeKind: models.DocumentRevisionChangeInitial,
		Summary:    "创建文档",
		CreatedBy:  userID,
	}, nil)
	revision, err := s.createCurrentRevisionWithRepo(repo, &doc, revisionDraft)
	if err != nil {
		return nil, nil, err
	}
	return &doc, revision, nil
}
