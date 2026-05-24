package models

import (
	"time"

	"github.com/google/uuid"
)

// Document represents an editable document inside a DocumentCollection.
// Content is stored as Plate-compatible JSON in a jsonb column.
type Document struct {
	ID           uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	CollectionID uuid.UUID  `gorm:"type:uuid;not null;index" json:"collection_id"`
	ParentID     *uuid.UUID `gorm:"type:uuid;index" json:"parent_id,omitempty"`
	Title        string     `gorm:"size:512;not null" json:"title"`
	Icon         string     `gorm:"size:32" json:"icon,omitempty"`
	Tags         string     `gorm:"type:jsonb;not null;default:'[]'" json:"tags"`
	Content      string     `gorm:"type:jsonb;not null;default:'{}'" json:"content"`
	Markdown     string     `gorm:"type:text" json:"markdown,omitempty"`
	Framework    string     `gorm:"type:text" json:"framework,omitempty"`
	Attachments  string     `gorm:"type:jsonb;not null;default:'{}'" json:"attachments"`
	SortOrder    int        `gorm:"not null;default:0" json:"sort_order"`
	WordCount    int        `gorm:"not null;default:0" json:"word_count"`
	IsArchived   bool       `gorm:"not null;default:false;index" json:"is_archived"`
	// Task 202605240500-doc-collections-pr2：置顶 doc 排在列表前
	IsPinned     bool       `gorm:"not null;default:false;index" json:"is_pinned"`
	CreatedBy    uuid.UUID  `gorm:"type:uuid;not null;index" json:"created_by"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

// TableName returns the table name for Document.
func (Document) TableName() string {
	return "documents"
}
