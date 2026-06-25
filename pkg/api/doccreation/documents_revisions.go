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
