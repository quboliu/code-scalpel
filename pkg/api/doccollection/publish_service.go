package doccollection

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// Publish exposes the caller's current live document body through
// published_revision_id. It snapshots documents.markdown/content first when
// the current revision does not already match the live body.
func (s *Service) Publish(userID, documentID uuid.UUID, expectedRevisionID *uuid.UUID) (*models.Document, error) {
	err := s.db.Transaction(func(tx *gorm.DB) error {
		locked, err := s.findOwnedDocumentForUpdate(tx, documentID, userID)
		if err != nil {
			return err
		}
		if expectedRevisionID != nil {
			if locked.CurrentRevisionID == nil || *locked.CurrentRevisionID != *expectedRevisionID {
				return ErrVersionConflict
			}
		}

		publishedRevisionID, err := ensureCurrentDocumentRevision(tx, locked, userID)
		if err != nil {
			return err
		}

		res := tx.Model(&models.Document{}).
			Where("id = ?", locked.ID).
			Scopes(assets.Scope("").Own(userID).Gorm()).
			Updates(map[string]any{
				"current_revision_id":   publishedRevisionID,
				"published_revision_id": publishedRevisionID,
				"visibility":            models.DocumentVisibilityPublic,
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrDocumentNotFound
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.GetDocument(documentID, userID)
}

// Unpublish removes a document from the public scope without deleting the
// owner draft or revision history.
func (s *Service) Unpublish(userID, documentID uuid.UUID) (*models.Document, error) {
	err := s.db.Transaction(func(tx *gorm.DB) error {
		locked, err := s.findOwnedDocumentForUpdate(tx, documentID, userID)
		if err != nil {
			return err
		}
		res := tx.Model(&models.Document{}).
			Where("id = ?", locked.ID).
			Scopes(assets.Scope("").Own(userID).Gorm()).
			Updates(map[string]any{
				"published_revision_id": nil,
				"visibility":            models.DocumentVisibilityPrivate,
			})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrDocumentNotFound
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return s.GetDocument(documentID, userID)
}

func (s *Service) findOwnedDocumentForUpdate(tx *gorm.DB, documentID, userID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("id = ?", documentID).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		First(&doc).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return &doc, nil
}

func ensureCurrentDocumentRevision(tx *gorm.DB, row *models.Document, userID uuid.UUID) (uuid.UUID, error) {
	liveContent := normalizeContent([]byte(row.Content))
	if row.CurrentRevisionID != nil {
		var current models.DocumentRevision
		err := tx.First(&current, "id = ? AND document_id = ?", *row.CurrentRevisionID, row.ID).Error
		if err == nil &&
			current.MarkdownSnapshot == row.Markdown &&
			normalizeContent([]byte(current.ContentSnapshot)) == liveContent {
			return current.ID, nil
		}
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return uuid.Nil, err
		}
	}

	revision := models.DocumentRevision{
		ID:               uuid.New(),
		DocumentID:       row.ID,
		ParentRevisionID: row.CurrentRevisionID,
		MarkdownSnapshot: row.Markdown,
		ContentSnapshot:  liveContent,
		PatchJSON:        "{}",
		SourceProjectIDs: "[]",
		DiagramUsages:    "[]",
		ChangeKind:       models.DocumentRevisionChangeManual,
		ApplyMode:        models.DocumentApplyModeConfirm,
		Summary:          "Publish snapshot",
		CreatedBy:        userID,
	}
	if err := tx.Create(&revision).Error; err != nil {
		return uuid.Nil, err
	}
	row.CurrentRevisionID = &revision.ID
	return revision.ID, nil
}
