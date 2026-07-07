package doccreation

import (
	"context"
	"log"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const docCreationSourceDocumentsMax = 500

// ListSourceDocuments exposes the same readable document pool used by
// paradigm auto-select: all non-archived documents owned by the user, plus
// documents shared with the user through document_collaborators.
func (s *Service) ListSourceDocuments(userID uuid.UUID) ([]SourceDocumentResponse, int64, error) {
	docs, total, truncated, err := s.listSourceDocumentsRaw(userID, docCreationSourceDocumentsMax)
	if err != nil {
		return nil, 0, err
	}
	if truncated {
		log.Printf("doccreation source documents truncated: user_id=%s limit=%d total=%d", userID, docCreationSourceDocumentsMax, total)
	}
	responses := make([]SourceDocumentResponse, len(docs))
	for i := range docs {
		responses[i] = toSourceDocumentResponse(docs[i])
	}
	return responses, total, nil
}

func (s *Service) listSourceDocumentsRaw(userID uuid.UUID, limit int) ([]models.Document, int64, bool, error) {
	if limit <= 0 {
		return []models.Document{}, 0, false, nil
	}

	total, err := s.repo.CountSourceDocuments(context.Background(), userID)
	if err != nil {
		return nil, 0, false, err
	}

	docs, err := s.repo.ListSourceDocumentsRaw(context.Background(), userID, limit)
	if err != nil {
		return nil, 0, false, err
	}
	return docs, total, total > int64(limit), nil
}

func toSourceDocumentResponse(doc models.Document) SourceDocumentResponse {
	return SourceDocumentResponse{
		ID:        doc.ID.String(),
		Title:     emptyAsUnset(doc.Title),
		Tags:      storedStringArray(doc.Tags),
		WordCount: doc.WordCount,
		Summary:   documentDisplaySummary(doc),
		UpdatedAt: doc.UpdatedAt.Format(time.RFC3339),
	}
}
