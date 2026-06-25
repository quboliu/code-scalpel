package doccreation

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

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

func currentRevisionIDSnapshot(doc *models.Document) *uuid.UUID {
	if doc == nil || doc.CurrentRevisionID == nil {
		return nil
	}
	revisionID := *doc.CurrentRevisionID
	return &revisionID
}

func documentRevisionWithDefaults(revision models.DocumentRevision) models.DocumentRevision {
	if revision.PatchJSON == "" {
		revision.PatchJSON = "{}"
	}
	if revision.SourceProjectIDs == "" {
		revision.SourceProjectIDs = "[]"
	}
	if revision.DiagramUsages == "" {
		revision.DiagramUsages = "[]"
	}
	if revision.ApplyMode == "" {
		revision.ApplyMode = models.DocumentApplyModeConfirm
	}
	return revision
}

type documentRevisionBody struct {
	markdownSnapshot     string
	contentSnapshot      string
	includeContentUpdate bool
}

func documentRevisionBodyWithContent(markdown, content string) documentRevisionBody {
	return documentRevisionBody{
		markdownSnapshot:     markdown,
		contentSnapshot:      content,
		includeContentUpdate: true,
	}
}

func documentRevisionBodyMarkdownOnly(markdown, contentSnapshot string) documentRevisionBody {
	return documentRevisionBody{
		markdownSnapshot: markdown,
		contentSnapshot:  contentSnapshot,
	}
}

func (b documentRevisionBody) withSnapshots(revision models.DocumentRevision) models.DocumentRevision {
	revision.MarkdownSnapshot = b.markdownSnapshot
	revision.ContentSnapshot = b.contentSnapshot
	return revision
}

func (b documentRevisionBody) documentUpdates(extra map[string]any) map[string]any {
	updates := make(map[string]any, len(extra)+3)
	for key, value := range extra {
		updates[key] = value
	}
	updates["markdown"] = b.markdownSnapshot
	if b.includeContentUpdate {
		updates["content"] = b.contentSnapshot
	}
	updates["word_count"] = computeWordCount(b.markdownSnapshot)
	return updates
}

type currentRevisionDraft struct {
	revision        models.DocumentRevision
	documentUpdates map[string]any
}

func currentRevisionDraftFromBody(
	body documentRevisionBody,
	revision models.DocumentRevision,
	extraDocumentUpdates map[string]any,
) currentRevisionDraft {
	return currentRevisionDraft{
		revision:        body.withSnapshots(revision),
		documentUpdates: body.documentUpdates(extraDocumentUpdates),
	}
}

func (d currentRevisionDraft) revisionInput() models.DocumentRevision {
	return d.revision
}

func (d currentRevisionDraft) updates() map[string]any {
	return d.documentUpdates
}

func (s *Service) createCurrentRevisionWithDB(
	db *gorm.DB,
	doc *models.Document,
	draft currentRevisionDraft,
) (*models.DocumentRevision, error) {
	if db == nil || doc == nil {
		return nil, ErrInvalidRequest
	}
	revision := draft.revisionInput()
	if revision.DocumentID == uuid.Nil {
		revision.DocumentID = doc.ID
	} else if revision.DocumentID != doc.ID {
		return nil, ErrInvalidRequest
	}
	if revision.ParentRevisionID == nil {
		revision.ParentRevisionID = currentRevisionIDSnapshot(doc)
	}
	revision = documentRevisionWithDefaults(revision)
	if err := db.Create(&revision).Error; err != nil {
		return nil, err
	}
	updates := documentUpdatesWithCurrentRevision(draft.updates(), revision.ID)
	if err := db.Model(doc).Updates(updates).Error; err != nil {
		return nil, err
	}
	doc.CurrentRevisionID = &revision.ID
	return &revision, nil
}

func documentUpdatesWithCurrentRevision(updates map[string]any, revisionID uuid.UUID) map[string]any {
	next := make(map[string]any, len(updates)+1)
	for key, value := range updates {
		next[key] = value
	}
	next["current_revision_id"] = revisionID
	return next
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
