package doccreation

import (
	"context"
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
	threads, err := s.repo.ListCommentThreadsByDocument(context.Background(), documentID)
	if err != nil {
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
	comments, err := s.repo.ListCommentsByThreadIDs(context.Background(), threadIDs)
	if err != nil {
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
	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		doc, err := s.findCommentableDocumentWithRepo(tx, userID, documentID)
		if err != nil {
			return err
		}
		var revisionID *uuid.UUID
		if req.RevisionID != nil && strings.TrimSpace(*req.RevisionID) != "" {
			parsed, err := uuid.Parse(strings.TrimSpace(*req.RevisionID))
			if err != nil {
				return ErrInvalidRequest
			}
			revision, err := tx.FindRevisionInDocument(context.Background(), parsed, doc.ID)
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
		if err := tx.CreateCommentThread(context.Background(), &thread); err != nil {
			return err
		}
		comment = models.DocumentComment{
			ID:         uuid.New(),
			ThreadID:   thread.ID,
			DocumentID: doc.ID,
			Body:       body,
			CreatedBy:  userID,
		}
		if err := tx.CreateComment(context.Background(), &comment); err != nil {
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
	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		found, err := tx.FindCommentThreadByID(context.Background(), threadID)
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrDocumentNotFound
			}
			return err
		}
		thread = *found
		if _, err := s.findCommentableDocumentWithRepo(tx, userID, thread.DocumentID); err != nil {
			return err
		}
		comment := models.DocumentComment{
			ID:         uuid.New(),
			ThreadID:   thread.ID,
			DocumentID: thread.DocumentID,
			Body:       body,
			CreatedBy:  userID,
		}
		if err := tx.CreateComment(context.Background(), &comment); err != nil {
			return err
		}
		if err := tx.UpdateCommentThreadFields(context.Background(), thread.ID, map[string]any{"updated_at": time.Now().UTC()}); err != nil {
			return err
		}
		comments, err = tx.ListCommentsByThread(context.Background(), thread.ID)
		return err
	})
	if err != nil {
		return nil, nil, err
	}
	return &thread, comments, nil
}

func (s *Service) ResolveCommentThread(userID, threadID uuid.UUID) (*models.DocumentCommentThread, []models.DocumentComment, error) {
	var thread models.DocumentCommentThread
	var comments []models.DocumentComment
	err := s.repo.WithinTx(context.Background(), func(tx Repository) error {
		found, err := tx.FindCommentThreadByID(context.Background(), threadID)
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrDocumentNotFound
			}
			return err
		}
		thread = *found
		if err := s.ensureCanResolveCommentThreadWithRepo(tx, userID, &thread); err != nil {
			return err
		}
		now := time.Now().UTC()
		if err := tx.UpdateCommentThreadFields(context.Background(), thread.ID, map[string]any{
			"status":      models.DocumentCommentThreadStatusResolved,
			"resolved_by": userID,
			"resolved_at": now,
		}); err != nil {
			return err
		}
		thread.Status = models.DocumentCommentThreadStatusResolved
		thread.ResolvedBy = &userID
		thread.ResolvedAt = &now
		comments, err = tx.ListCommentsByThread(context.Background(), thread.ID)
		return err
	})
	if err != nil {
		return nil, nil, err
	}
	return &thread, comments, nil
}

func (s *Service) findCommentableDocumentWithRepo(repo Repository, userID, documentID uuid.UUID) (*models.Document, error) {
	if doc, err := s.findOwnedDocumentWithRepo(repo, userID, documentID); err == nil {
		return doc, nil
	} else if !errors.Is(err, ErrDocumentNotFound) {
		return nil, err
	}
	role, err := repo.FindDocumentCollaboratorRole(context.Background(), documentID, userID)
	if err != nil {
		return nil, err
	}
	if role != models.DocumentCollaboratorCommenter && role != models.DocumentCollaboratorEditor && role != models.DocumentCollaboratorOwner {
		return nil, ErrForbidden
	}
	return s.findReadableDocumentWithRepo(repo, userID, documentID)
}

func (s *Service) ensureCanResolveCommentThreadWithRepo(repo Repository, userID uuid.UUID, thread *models.DocumentCommentThread) error {
	if thread.CreatedBy == userID {
		return nil
	}
	if _, err := s.findOwnedDocumentWithRepo(repo, userID, thread.DocumentID); err == nil {
		return nil
	} else if !errors.Is(err, ErrDocumentNotFound) {
		return err
	}
	role, err := repo.FindDocumentCollaboratorRole(context.Background(), thread.DocumentID, userID)
	if err != nil {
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
