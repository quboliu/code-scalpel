package assets

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/pkg/events"
)

// PublishPointerConfig is the shared skeleton for versioned publish/unpublish
// flows. Type-specific services inject the row model, owner/id accessors and
// snapshot callback; the helper owns the common lock, owner check and pointer
// mutation.
type PublishPointerConfig[T any] struct {
	Model                  any
	IDColumn               string
	OwnerColumn            string
	VisibilityColumn       string
	PublishedPointerColumn string
	PublicValue            any
	PrivateValue           any
	NotFound               error
	AssetID                func(*T) uuid.UUID
	OwnerID                func(*T) uuid.UUID
	Freeze                 func(*gorm.DB, *T) (uuid.UUID, map[string]any, error)
	BeforeUnpublish        func(*gorm.DB, *T) (map[string]any, error)
}

var eventPublisher events.Publisher

func SetEventPublisher(publisher events.Publisher) {
	eventPublisher = publisher
}

// PublishPointer locks an asset row, verifies ownership, freezes the public
// frame through cfg.Freeze and updates visibility plus the published pointer.
func PublishPointer[T any](tx *gorm.DB, cfg PublishPointerConfig[T], userID, id uuid.UUID) error {
	row, err := loadPublishPointerRow(tx, cfg, id)
	if err != nil {
		return err
	}
	if cfg.OwnerID(row) != userID {
		return cfg.notFound()
	}
	versionID, extraUpdates, err := cfg.Freeze(tx, row)
	if err != nil {
		return err
	}
	updates := map[string]any{
		cfg.visibilityColumn():       cfg.publicValue(),
		cfg.publishedPointerColumn(): versionID,
	}
	for k, v := range extraUpdates {
		updates[k] = v
	}
	if err := updatePublishPointerRow(tx, cfg, userID, cfg.AssetID(row), updates); err != nil {
		return err
	}
	payload, err := events.NewAssetPublishedPayload(
		cfg.AssetID(row).String(),
		userID.String(),
		cfg.publicValue(),
		versionID.String(),
		time.Now(),
	).Map()
	if err != nil {
		slog.Default().Warn("asset.published payload build failed", "asset_id", cfg.AssetID(row), "error", err)
		return nil
	}
	events.PublishBestEffort(context.Background(), eventPublisher, slog.Default(), events.Event{
		Type:    events.TypeAssetPublished,
		Payload: payload,
	})
	return nil
}

// UnpublishPointer locks an asset row, verifies ownership and clears the
// published pointer while making the asset private.
func UnpublishPointer[T any](tx *gorm.DB, cfg PublishPointerConfig[T], userID, id uuid.UUID) error {
	row, err := loadPublishPointerRow(tx, cfg, id)
	if err != nil {
		return err
	}
	if cfg.OwnerID(row) != userID {
		return cfg.notFound()
	}
	updates := map[string]any{
		cfg.visibilityColumn():       cfg.privateValue(),
		cfg.publishedPointerColumn(): nil,
	}
	if cfg.BeforeUnpublish != nil {
		extraUpdates, err := cfg.BeforeUnpublish(tx, row)
		if err != nil {
			return err
		}
		for k, v := range extraUpdates {
			updates[k] = v
		}
	}
	return updatePublishPointerRow(tx, cfg, userID, cfg.AssetID(row), updates)
}

func loadPublishPointerRow[T any](tx *gorm.DB, cfg PublishPointerConfig[T], id uuid.UUID) (*T, error) {
	var row T
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		First(&row, cfg.idColumn()+" = ?", id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, cfg.notFound()
		}
		return nil, err
	}
	return &row, nil
}

func updatePublishPointerRow[T any](tx *gorm.DB, cfg PublishPointerConfig[T], userID, id uuid.UUID, updates map[string]any) error {
	model := cfg.Model
	if model == nil {
		var row T
		model = &row
	}
	res := tx.Model(model).
		Where(cfg.idColumn()+" = ? AND "+cfg.ownerColumn()+" = ?", id, userID).
		Updates(updates)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return cfg.notFound()
	}
	return nil
}

func (c PublishPointerConfig[T]) idColumn() string {
	return firstNonEmpty(c.IDColumn, "id")
}

func (c PublishPointerConfig[T]) ownerColumn() string {
	return firstNonEmpty(c.OwnerColumn, DefaultOwnerColumn)
}

func (c PublishPointerConfig[T]) visibilityColumn() string {
	return firstNonEmpty(c.VisibilityColumn, DefaultVisibilityColumn)
}

func (c PublishPointerConfig[T]) publishedPointerColumn() string {
	return firstNonEmpty(c.PublishedPointerColumn, DefaultPublishedColumn)
}

func (c PublishPointerConfig[T]) publicValue() any {
	if c.PublicValue != nil {
		return c.PublicValue
	}
	return PublicVisibility
}

func (c PublishPointerConfig[T]) privateValue() any {
	if c.PrivateValue != nil {
		return c.PrivateValue
	}
	return "private"
}

func (c PublishPointerConfig[T]) notFound() error {
	if c.NotFound != nil {
		return c.NotFound
	}
	return gorm.ErrRecordNotFound
}
