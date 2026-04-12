package models

import (
	"time"

	"github.com/google/uuid"
)

// DocumentCollection groups a set of documents owned by a user. It replaces
// the "document template" concept in favour of per-user collections of
// editable documents.
type DocumentCollection struct {
	ID          uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	OwnerID     uuid.UUID `gorm:"type:uuid;not null;index;uniqueIndex:idx_doc_coll_owner_slug,priority:1" json:"owner_id"`
	Name        string    `gorm:"size:255;not null" json:"name"`
	Slug        string    `gorm:"size:255;not null;uniqueIndex:idx_doc_coll_owner_slug,priority:2" json:"slug"`
	Icon        string    `gorm:"size:32" json:"icon,omitempty"`
	Description string    `gorm:"type:text" json:"description,omitempty"`
	Visibility  string    `gorm:"size:32;not null;default:'private';index" json:"visibility"`
	SortOrder   int       `gorm:"not null;default:0" json:"sort_order"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// TableName returns the table name for DocumentCollection.
func (DocumentCollection) TableName() string {
	return "document_collections"
}
