package doccreation

import (
	"log"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const docCreationSourceDocumentsMax = 500

// ListSourceDocuments exposes the same readable document pool used by
// paradigm auto-select: all non-archived documents in collections owned by the
// user, plus documents shared with the user through document_collaborators.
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

	var total int64
	if err := s.sourceDocumentsQuery(userID).
		Select("COUNT(DISTINCT documents.id)").
		Scan(&total).Error; err != nil {
		return nil, 0, false, err
	}

	var docs []models.Document
	err := s.sourceDocumentsQuery(userID).
		Select("DISTINCT documents.*").
		Order("documents.is_pinned DESC, documents.updated_at DESC, documents.created_at DESC").
		Limit(limit).
		Find(&docs).Error
	if err != nil {
		return nil, 0, false, err
	}
	return docs, total, total > int64(limit), nil
}

func (s *Service) sourceDocumentsQuery(userID uuid.UUID) *gorm.DB {
	return s.db.Table("documents").
		Joins("JOIN document_collections dc ON dc.id = documents.collection_id").
		Joins("LEFT JOIN document_collaborators dco ON dco.document_id = documents.id AND dco.user_id = ?", userID).
		Where("documents.is_archived = false AND (dc.owner_id = ? OR dco.user_id IS NOT NULL)", userID)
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
