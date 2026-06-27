package models

import (
	"errors"
	"testing"

	"github.com/google/uuid"
)

func TestDocumentBeforeCreateRejectsMissingOwner(t *testing.T) {
	doc := Document{
		CollectionID: uuid.New(),
		Title:        "missing owner",
		CreatedBy:    uuid.New(),
	}

	if err := doc.BeforeCreate(nil); !errors.Is(err, ErrDocumentOwnerRequired) {
		t.Fatalf("BeforeCreate err = %v, want ErrDocumentOwnerRequired", err)
	}
}

func TestDocumentBeforeCreateDefaultsPrivateVisibility(t *testing.T) {
	doc := Document{
		CollectionID: uuid.New(),
		OwnerID:      uuid.New(),
		Title:        "owned",
		CreatedBy:    uuid.New(),
	}

	if err := doc.BeforeCreate(nil); err != nil {
		t.Fatalf("BeforeCreate: %v", err)
	}
	if doc.Visibility != DocumentVisibilityPrivate {
		t.Fatalf("visibility = %q, want %q", doc.Visibility, DocumentVisibilityPrivate)
	}
}

func TestDocumentBeforeCreateRejectsInvalidVisibility(t *testing.T) {
	doc := Document{
		CollectionID: uuid.New(),
		OwnerID:      uuid.New(),
		Visibility:   "system",
		Title:        "bad visibility",
		CreatedBy:    uuid.New(),
	}

	if err := doc.BeforeCreate(nil); !errors.Is(err, ErrDocumentVisibilityInvalid) {
		t.Fatalf("BeforeCreate err = %v, want ErrDocumentVisibilityInvalid", err)
	}
}
