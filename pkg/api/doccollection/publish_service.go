package doccollection

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Publish exposes the caller's current live document body through
// published_revision_id. It snapshots documents.markdown/content first when
// the current revision does not already match the live body.
//
// The atomic snapshot + pointer-flip lives in Repository.PublishDocument
// (row-level lock + revision creation + scoped update, all inside one DB
// transaction); see repository_gorm.go for the mechanics.
func (s *Service) Publish(userID, documentID uuid.UUID, expectedRevisionID *uuid.UUID) (*models.Document, error) {
	ctx := context.Background()
	if err := s.repo.PublishDocument(ctx, userID, documentID, expectedRevisionID); err != nil {
		return nil, err
	}
	return s.GetDocument(documentID, userID)
}

// Unpublish removes a document from the public scope without deleting the
// owner draft or revision history.
func (s *Service) Unpublish(userID, documentID uuid.UUID) (*models.Document, error) {
	ctx := context.Background()
	if err := s.repo.UnpublishDocument(ctx, userID, documentID); err != nil {
		return nil, err
	}
	return s.GetDocument(documentID, userID)
}
