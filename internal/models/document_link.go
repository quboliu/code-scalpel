package models

import (
	"time"

	"github.com/google/uuid"
)

// DocumentLink represents a bidirectional link between two documents/templates.
// Created when a document contains a [[doc-link]] reference to another document.
type DocumentLink struct {
	ID               uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	SourceTemplateID uuid.UUID `gorm:"type:uuid;not null;index:idx_doclink_source" json:"source_template_id"`
	SourceVersionID  uuid.UUID `gorm:"type:uuid;not null;index:idx_doclink_source_version" json:"source_version_id"`
	TargetTemplateID uuid.UUID `gorm:"type:uuid;not null;index:idx_doclink_target" json:"target_template_id"`
	AnchorText       string    `gorm:"type:varchar(255)" json:"anchor_text"`
	ContextSnippet   string    `gorm:"type:text" json:"context_snippet"`
	BlockIndex       int       `gorm:"type:int;default:0" json:"block_index"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`

	// Associations (not stored, used for preloading)
	SourceTemplate *Template `gorm:"foreignKey:SourceTemplateID" json:"-"`
	TargetTemplate *Template `gorm:"foreignKey:TargetTemplateID" json:"-"`
}

// TableName returns the table name for DocumentLink.
func (DocumentLink) TableName() string {
	return "document_links"
}
