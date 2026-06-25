package doccreation

import (
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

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
			ParentRevisionID:          currentRevisionIDSnapshot(doc),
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
