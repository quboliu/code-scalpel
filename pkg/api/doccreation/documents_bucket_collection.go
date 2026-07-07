package doccreation

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const (
	// CreationDraftsCollectionSlug is the per-user system collection that keeps
	// Workbench Doc drafts separate from the published document/template pools.
	CreationDraftsCollectionSlug = models.CreationDraftsCollectionSlug
)

// EnsureCreationDraftsCollection returns the user's reserved draft collection.
func (s *Service) EnsureCreationDraftsCollection(userID uuid.UUID) (*models.DocumentCollection, error) {
	return s.ensureCreationDraftsCollectionWithRepo(s.repo, userID)
}

func (s *Service) ensureCreationDraftsCollectionWithRepo(repo Repository, userID uuid.UUID) (*models.DocumentCollection, error) {
	existing, err := repo.FindCollectionBySlug(context.Background(), userID, CreationDraftsCollectionSlug)
	if err == nil {
		return existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	collection := models.DocumentCollection{
		OwnerID:     userID,
		Name:        "创作草稿",
		Slug:        CreationDraftsCollectionSlug,
		Icon:        "✍️",
		Description: "Workbench Doc 创作模式的草稿集合",
	}
	if err := repo.CreateCollection(context.Background(), &collection); err != nil {
		retry, ferr := repo.FindCollectionBySlug(context.Background(), userID, CreationDraftsCollectionSlug)
		if ferr == nil {
			return retry, nil
		}
		return nil, err
	}
	return &collection, nil
}
