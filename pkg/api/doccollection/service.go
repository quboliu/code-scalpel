package doccollection

import (
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	// ErrCollectionNotFound is returned when a collection is not visible to the user.
	ErrCollectionNotFound = errors.New("document collection not found")
	// ErrDocumentNotFound is returned when a document is not visible to the user.
	ErrDocumentNotFound = errors.New("document not found")
	// ErrSlugConflict indicates the generated slug is unavailable after retries.
	ErrSlugConflict = errors.New("document collection slug already exists")
	// ErrInvalidParent indicates the parent document does not belong to the same collection.
	ErrInvalidParent = errors.New("invalid parent document")
)

// Service handles document collection business logic.
type Service struct {
	db *gorm.DB
}

// NewService creates a new document collection service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// ListCollections lists collections owned by the current user.
func (s *Service) ListCollections(userID uuid.UUID) ([]models.DocumentCollection, error) {
	var collections []models.DocumentCollection
	if err := s.db.Where("owner_id = ?", userID).
		Order("sort_order ASC, created_at ASC").
		Find(&collections).Error; err != nil {
		return nil, err
	}
	return collections, nil
}

// CreateCollection creates a new collection owned by the user. A unique slug
// is auto-generated from the name when the caller does not supply one.
func (s *Service) CreateCollection(userID uuid.UUID, req CreateCollectionRequest) (*models.DocumentCollection, error) {
	baseSlug := strings.TrimSpace(req.Slug)
	if baseSlug == "" {
		baseSlug = slugify(req.Name)
	} else {
		baseSlug = slugify(baseSlug)
	}
	if baseSlug == "" {
		baseSlug = "collection"
	}

	slug, err := s.resolveUniqueSlug(baseSlug)
	if err != nil {
		return nil, err
	}

	collection := models.DocumentCollection{
		OwnerID:     userID,
		Name:        strings.TrimSpace(req.Name),
		Slug:        slug,
		Icon:        req.Icon,
		Description: req.Description,
		Visibility:  "private",
	}

	if err := s.db.Create(&collection).Error; err != nil {
		return nil, err
	}
	return &collection, nil
}

// GetCollection fetches a collection owned by the user.
func (s *Service) GetCollection(collectionID, userID uuid.UUID) (*models.DocumentCollection, error) {
	return s.findOwnedCollection(collectionID, userID)
}

// UpdateCollection updates mutable fields on a user-owned collection.
func (s *Service) UpdateCollection(collectionID, userID uuid.UUID, req UpdateCollectionRequest) (*models.DocumentCollection, error) {
	collection, err := s.findOwnedCollection(collectionID, userID)
	if err != nil {
		return nil, err
	}

	updates := map[string]interface{}{}
	if req.Name != nil {
		updates["name"] = strings.TrimSpace(*req.Name)
	}
	if req.Icon != nil {
		updates["icon"] = *req.Icon
	}
	if req.Description != nil {
		updates["description"] = *req.Description
	}

	if len(updates) > 0 {
		if err := s.db.Model(collection).Updates(updates).Error; err != nil {
			return nil, err
		}
	}

	if err := s.db.First(collection, "id = ?", collection.ID).Error; err != nil {
		return nil, err
	}
	return collection, nil
}

// DeleteCollection deletes a collection and cascades all documents within it.
func (s *Service) DeleteCollection(collectionID, userID uuid.UUID) error {
	collection, err := s.findOwnedCollection(collectionID, userID)
	if err != nil {
		return err
	}

	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("collection_id = ?", collection.ID).
			Delete(&models.Document{}).Error; err != nil {
			return err
		}
		return tx.Delete(collection).Error
	})
}

// ListDocuments lists documents belonging to a user-owned collection.
func (s *Service) ListDocuments(collectionID, userID uuid.UUID) ([]models.Document, error) {
	collection, err := s.findOwnedCollection(collectionID, userID)
	if err != nil {
		return nil, err
	}

	var docs []models.Document
	if err := s.db.Where("collection_id = ?", collection.ID).
		Order("sort_order ASC, created_at ASC").
		Find(&docs).Error; err != nil {
		return nil, err
	}
	return docs, nil
}

// CreateDocument creates a new document inside a user-owned collection.
func (s *Service) CreateDocument(collectionID, userID uuid.UUID, req CreateDocumentRequest) (*models.Document, error) {
	collection, err := s.findOwnedCollection(collectionID, userID)
	if err != nil {
		return nil, err
	}

	var parentID *uuid.UUID
	if req.ParentID != nil && *req.ParentID != "" {
		parsed, err := uuid.Parse(*req.ParentID)
		if err != nil {
			return nil, ErrInvalidParent
		}
		var parent models.Document
		if err := s.db.First(&parent, "id = ? AND collection_id = ?", parsed, collection.ID).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, ErrInvalidParent
			}
			return nil, err
		}
		parentID = &parsed
	}

	content := normalizeContent(req.Content)

	doc := models.Document{
		CollectionID: collection.ID,
		ParentID:     parentID,
		Title:        strings.TrimSpace(req.Title),
		Icon:         req.Icon,
		Content:      content,
		Markdown:     req.Markdown,
		WordCount:    computeWordCount(req.Markdown),
		CreatedBy:    userID,
	}

	if err := s.db.Create(&doc).Error; err != nil {
		return nil, err
	}
	return &doc, nil
}

// GetDocument fetches a document owned (via its collection) by the user.
func (s *Service) GetDocument(documentID, userID uuid.UUID) (*models.Document, error) {
	return s.findOwnedDocument(documentID, userID)
}

// UpdateDocument applies a partial update to a user-owned document.
func (s *Service) UpdateDocument(documentID, userID uuid.UUID, req UpdateDocumentRequest) (*models.Document, error) {
	doc, err := s.findOwnedDocument(documentID, userID)
	if err != nil {
		return nil, err
	}

	updates := map[string]interface{}{}
	if req.Title != nil {
		updates["title"] = strings.TrimSpace(*req.Title)
	}
	if req.Icon != nil {
		updates["icon"] = *req.Icon
	}
	if req.Content != nil {
		updates["content"] = normalizeContent(*req.Content)
	}
	if req.Markdown != nil {
		updates["markdown"] = *req.Markdown
		updates["word_count"] = computeWordCount(*req.Markdown)
	}
	if req.IsArchived != nil {
		updates["is_archived"] = *req.IsArchived
	}

	if len(updates) > 0 {
		if err := s.db.Model(doc).Updates(updates).Error; err != nil {
			return nil, err
		}
	}

	if err := s.db.First(doc, "id = ?", doc.ID).Error; err != nil {
		return nil, err
	}
	return doc, nil
}

// DeleteDocument deletes a user-owned document.
func (s *Service) DeleteDocument(documentID, userID uuid.UUID) error {
	doc, err := s.findOwnedDocument(documentID, userID)
	if err != nil {
		return err
	}
	return s.db.Delete(doc).Error
}

func (s *Service) findOwnedCollection(collectionID, userID uuid.UUID) (*models.DocumentCollection, error) {
	var collection models.DocumentCollection
	if err := s.db.First(&collection, "id = ? AND owner_id = ?", collectionID, userID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrCollectionNotFound
		}
		return nil, err
	}
	return &collection, nil
}

func (s *Service) findOwnedDocument(documentID, userID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	if err := s.db.First(&doc, "id = ? AND created_by = ?", documentID, userID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}

	// Defence in depth: confirm the parent collection is still owned by the user.
	var count int64
	if err := s.db.Model(&models.DocumentCollection{}).
		Where("id = ? AND owner_id = ?", doc.CollectionID, userID).
		Count(&count).Error; err != nil {
		return nil, err
	}
	if count == 0 {
		return nil, ErrDocumentNotFound
	}
	return &doc, nil
}

// resolveUniqueSlug returns a slug that does not collide with existing rows,
// retrying with numeric suffixes until a free slot is found.
func (s *Service) resolveUniqueSlug(baseSlug string) (string, error) {
	candidate := baseSlug
	for i := 2; i < 100; i++ {
		var count int64
		if err := s.db.Model(&models.DocumentCollection{}).
			Where("slug = ?", candidate).
			Count(&count).Error; err != nil {
			return "", err
		}
		if count == 0 {
			return candidate, nil
		}
		candidate = fmt.Sprintf("%s-%d", baseSlug, i)
	}
	return "", ErrSlugConflict
}

// slugify produces a lowercase hyphenated slug, stripping non-alphanumerics.
func slugify(raw string) string {
	lower := strings.ToLower(strings.TrimSpace(raw))
	var b strings.Builder
	prevHyphen := false
	for _, r := range lower {
		switch {
		case (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9'):
			b.WriteRune(r)
			prevHyphen = false
		case r == ' ' || r == '-' || r == '_':
			if !prevHyphen && b.Len() > 0 {
				b.WriteRune('-')
				prevHyphen = true
			}
		}
	}
	return strings.TrimRight(b.String(), "-")
}

// computeWordCount returns a naive whitespace-delimited word count.
func computeWordCount(markdown string) int {
	if markdown == "" {
		return 0
	}
	return len(strings.Fields(markdown))
}

// normalizeContent returns the JSON payload as string, defaulting to an empty object.
func normalizeContent(raw []byte) string {
	if len(raw) == 0 {
		return "{}"
	}
	return string(raw)
}
