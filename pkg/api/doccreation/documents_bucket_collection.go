package doccreation

import (
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

const (
	// CreationDraftsCollectionSlug is the per-user system collection that keeps
	// Workbench Doc drafts separate from the published document/template pools.
	CreationDraftsCollectionSlug = models.CreationDraftsCollectionSlug
)

// EnsureCreationDraftsCollection returns the user's reserved draft collection.
func (s *Service) EnsureCreationDraftsCollection(userID uuid.UUID) (*models.DocumentCollection, error) {
	return s.ensureCreationDraftsCollection(s.db, userID)
}

func (s *Service) ensureCreationDraftsCollection(db *gorm.DB, userID uuid.UUID) (*models.DocumentCollection, error) {
	var existing models.DocumentCollection
	err := db.Scopes(assets.Scope("").Own(userID).Gorm()).
		Where("slug = ?", CreationDraftsCollectionSlug).
		First(&existing).Error
	if err == nil {
		return &existing, nil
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
	if err := db.Create(&collection).Error; err != nil {
		var retry models.DocumentCollection
		if ferr := db.Scopes(assets.Scope("").Own(userID).Gorm()).
			Where("slug = ?", CreationDraftsCollectionSlug).
			First(&retry).Error; ferr == nil {
			return &retry, nil
		}
		return nil, err
	}
	return &collection, nil
}
