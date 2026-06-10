package doccreation

import (
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func (s *Service) ListCommentThreads(userID, documentID uuid.UUID) ([]models.DocumentCommentThread, map[uuid.UUID][]models.DocumentComment, error) {
	if _, err := s.findReadableDocument(userID, documentID); err != nil {
		return nil, nil, err
	}
	var threads []models.DocumentCommentThread
	if err := s.db.Where("document_id = ?", documentID).Order("updated_at DESC, created_at DESC").Find(&threads).Error; err != nil {
		return nil, nil, err
	}
	threadIDs := make([]uuid.UUID, len(threads))
	for i := range threads {
		threadIDs[i] = threads[i].ID
	}
	commentsByThread := map[uuid.UUID][]models.DocumentComment{}
	if len(threadIDs) == 0 {
		return threads, commentsByThread, nil
	}
	var comments []models.DocumentComment
	if err := s.db.Where("thread_id IN ?", threadIDs).Order("created_at ASC").Find(&comments).Error; err != nil {
		return nil, nil, err
	}
	for i := range comments {
		comment := comments[i]
		commentsByThread[comment.ThreadID] = append(commentsByThread[comment.ThreadID], comment)
	}
	return threads, commentsByThread, nil
}

func (s *Service) CreateCommentThread(userID, documentID uuid.UUID, req CreateCommentThreadRequest) (*models.DocumentCommentThread, []models.DocumentComment, error) {
	body := strings.TrimSpace(req.Body)
	if body == "" {
		return nil, nil, ErrInvalidRequest
	}
	var thread models.DocumentCommentThread
	var comment models.DocumentComment
	err := s.db.Transaction(func(tx *gorm.DB) error {
		doc, err := s.findCommentableDocumentWithDB(tx, userID, documentID)
		if err != nil {
			return err
		}
		var revisionID *uuid.UUID
		if req.RevisionID != nil && strings.TrimSpace(*req.RevisionID) != "" {
			parsed, err := uuid.Parse(strings.TrimSpace(*req.RevisionID))
			if err != nil {
				return ErrInvalidRequest
			}
			var revision models.DocumentRevision
			err = tx.Where("id = ? AND document_id = ?", parsed, doc.ID).First(&revision).Error
			if err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return ErrRevisionNotFound
				}
				return err
			}
			revisionID = &revision.ID
		}
		anchorType := normalizeCommentAnchorType(req.AnchorType)
		anchorJSON, err := normalizeJSON(req.AnchorJSON, "{}")
		if err != nil {
			return ErrInvalidRequest
		}
		thread = models.DocumentCommentThread{
			ID:         uuid.New(),
			DocumentID: doc.ID,
			RevisionID: revisionID,
			AnchorType: anchorType,
			AnchorJSON: anchorJSON,
			Status:     models.DocumentCommentThreadStatusOpen,
			CreatedBy:  userID,
		}
		if err := tx.Create(&thread).Error; err != nil {
			return err
		}
		comment = models.DocumentComment{
			ID:         uuid.New(),
			ThreadID:   thread.ID,
			DocumentID: doc.ID,
			Body:       body,
			CreatedBy:  userID,
		}
		if err := tx.Create(&comment).Error; err != nil {
			return err
		}
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return &thread, []models.DocumentComment{comment}, nil
}

func (s *Service) ReplyCommentThread(userID, threadID uuid.UUID, req ReplyCommentRequest) (*models.DocumentCommentThread, []models.DocumentComment, error) {
	body := strings.TrimSpace(req.Body)
	if body == "" {
		return nil, nil, ErrInvalidRequest
	}
	var thread models.DocumentCommentThread
	var comments []models.DocumentComment
	err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.First(&thread, "id = ?", threadID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrDocumentNotFound
			}
			return err
		}
		if _, err := s.findCommentableDocumentWithDB(tx, userID, thread.DocumentID); err != nil {
			return err
		}
		comment := models.DocumentComment{
			ID:         uuid.New(),
			ThreadID:   thread.ID,
			DocumentID: thread.DocumentID,
			Body:       body,
			CreatedBy:  userID,
		}
		if err := tx.Create(&comment).Error; err != nil {
			return err
		}
		if err := tx.Model(&thread).Update("updated_at", time.Now().UTC()).Error; err != nil {
			return err
		}
		return tx.Where("thread_id = ?", thread.ID).Order("created_at ASC").Find(&comments).Error
	})
	if err != nil {
		return nil, nil, err
	}
	return &thread, comments, nil
}

func (s *Service) ResolveCommentThread(userID, threadID uuid.UUID) (*models.DocumentCommentThread, []models.DocumentComment, error) {
	var thread models.DocumentCommentThread
	var comments []models.DocumentComment
	err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.First(&thread, "id = ?", threadID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrDocumentNotFound
			}
			return err
		}
		if err := s.ensureCanResolveCommentThreadWithDB(tx, userID, &thread); err != nil {
			return err
		}
		now := time.Now().UTC()
		if err := tx.Model(&thread).Updates(map[string]any{
			"status":      models.DocumentCommentThreadStatusResolved,
			"resolved_by": userID,
			"resolved_at": now,
		}).Error; err != nil {
			return err
		}
		thread.Status = models.DocumentCommentThreadStatusResolved
		thread.ResolvedBy = &userID
		thread.ResolvedAt = &now
		return tx.Where("thread_id = ?", thread.ID).Order("created_at ASC").Find(&comments).Error
	})
	if err != nil {
		return nil, nil, err
	}
	return &thread, comments, nil
}

func (s *Service) findCommentableDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	if doc, err := s.findOwnedDocumentWithDB(db, userID, documentID); err == nil {
		return doc, nil
	} else if !errors.Is(err, ErrDocumentNotFound) {
		return nil, err
	}
	var role string
	if err := db.Model(&models.DocumentCollaborator{}).Select("role").Where("document_id = ? AND user_id = ?", documentID, userID).Scan(&role).Error; err != nil {
		return nil, err
	}
	if role != models.DocumentCollaboratorCommenter && role != models.DocumentCollaboratorEditor && role != models.DocumentCollaboratorOwner {
		return nil, ErrForbidden
	}
	return s.findReadableDocumentWithDB(db, userID, documentID)
}

func (s *Service) ensureCanResolveCommentThreadWithDB(db *gorm.DB, userID uuid.UUID, thread *models.DocumentCommentThread) error {
	if thread.CreatedBy == userID {
		return nil
	}
	if _, err := s.findOwnedDocumentWithDB(db, userID, thread.DocumentID); err == nil {
		return nil
	} else if !errors.Is(err, ErrDocumentNotFound) {
		return err
	}
	var role string
	if err := db.Model(&models.DocumentCollaborator{}).Select("role").Where("document_id = ? AND user_id = ?", thread.DocumentID, userID).Scan(&role).Error; err != nil {
		return err
	}
	if role == models.DocumentCollaboratorEditor || role == models.DocumentCollaboratorOwner {
		return nil
	}
	return ErrForbidden
}

func normalizeCommentAnchorType(value string) string {
	switch strings.TrimSpace(value) {
	case models.DocumentCommentAnchorLine:
		return models.DocumentCommentAnchorLine
	case models.DocumentCommentAnchorRange:
		return models.DocumentCommentAnchorRange
	default:
		return models.DocumentCommentAnchorDocument
	}
}
