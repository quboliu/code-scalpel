package assets

import (
	"errors"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type publishPointerAsset struct {
	ID                 uuid.UUID `gorm:"type:text;primaryKey"`
	OwnerID            uuid.UUID `gorm:"type:text"`
	Visibility         string
	PublishedVersionID *uuid.UUID `gorm:"type:text"`
}

func (publishPointerAsset) TableName() string { return "publish_pointer_assets" }

func TestPublishPointerAndUnpublishPointer(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if err := db.AutoMigrate(&publishPointerAsset{}); err != nil {
		t.Fatal(err)
	}
	ownerID := uuid.New()
	assetID := uuid.New()
	versionID := uuid.New()
	if err := db.Create(&publishPointerAsset{ID: assetID, OwnerID: ownerID, Visibility: "private"}).Error; err != nil {
		t.Fatal(err)
	}

	cfg := PublishPointerConfig[publishPointerAsset]{
		NotFound:     gorm.ErrRecordNotFound,
		PublicValue:  "public",
		PrivateValue: "private",
		AssetID: func(row *publishPointerAsset) uuid.UUID {
			return row.ID
		},
		OwnerID: func(row *publishPointerAsset) uuid.UUID {
			return row.OwnerID
		},
		Freeze: func(_ *gorm.DB, _ *publishPointerAsset) (uuid.UUID, map[string]any, error) {
			return versionID, nil, nil
		},
	}

	if err := db.Transaction(func(tx *gorm.DB) error {
		return PublishPointer(tx, cfg, ownerID, assetID)
	}); err != nil {
		t.Fatal(err)
	}
	var row publishPointerAsset
	if err := db.First(&row, "id = ?", assetID).Error; err != nil {
		t.Fatal(err)
	}
	if row.Visibility != "public" || row.PublishedVersionID == nil || *row.PublishedVersionID != versionID {
		t.Fatalf("published row = %+v, want public pointer %s", row, versionID)
	}

	if err := db.Transaction(func(tx *gorm.DB) error {
		return UnpublishPointer(tx, cfg, ownerID, assetID)
	}); err != nil {
		t.Fatal(err)
	}
	var unpublished publishPointerAsset
	if err := db.First(&unpublished, "id = ?", assetID).Error; err != nil {
		t.Fatal(err)
	}
	if unpublished.Visibility != "private" || unpublished.PublishedVersionID != nil {
		t.Fatalf("unpublished row = %+v, want private nil pointer", unpublished)
	}
}

func TestPublishPointerRejectsNonOwner(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if err := db.AutoMigrate(&publishPointerAsset{}); err != nil {
		t.Fatal(err)
	}
	ownerID := uuid.New()
	assetID := uuid.New()
	notFound := errors.New("not found")
	if err := db.Create(&publishPointerAsset{ID: assetID, OwnerID: ownerID, Visibility: "private"}).Error; err != nil {
		t.Fatal(err)
	}

	cfg := PublishPointerConfig[publishPointerAsset]{
		NotFound: notFound,
		AssetID: func(row *publishPointerAsset) uuid.UUID {
			return row.ID
		},
		OwnerID: func(row *publishPointerAsset) uuid.UUID {
			return row.OwnerID
		},
		Freeze: func(_ *gorm.DB, _ *publishPointerAsset) (uuid.UUID, map[string]any, error) {
			return uuid.New(), nil, nil
		},
	}
	err = db.Transaction(func(tx *gorm.DB) error {
		return PublishPointer(tx, cfg, uuid.New(), assetID)
	})
	if !errors.Is(err, notFound) {
		t.Fatalf("err = %v, want %v", err, notFound)
	}
}
