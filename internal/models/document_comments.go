package models

import (
	"time"

	"github.com/google/uuid"
)

const (
	DocumentCommentThreadStatusOpen     = "open"
	DocumentCommentThreadStatusResolved = "resolved"

	DocumentCommentAnchorDocument = "document"
	DocumentCommentAnchorLine     = "line"
	DocumentCommentAnchorRange    = "range"
)

type DocumentCommentThread struct {
	ID         uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	DocumentID uuid.UUID  `gorm:"type:uuid;not null;index" json:"document_id"`
	RevisionID *uuid.UUID `gorm:"type:uuid;index" json:"revision_id,omitempty"`
	AnchorType string     `gorm:"size:32;not null;default:'document';index" json:"anchor_type"`
	AnchorJSON string     `gorm:"type:jsonb;not null;default:'{}'" json:"anchor_json"`
	Status     string     `gorm:"size:32;not null;default:'open';index" json:"status"`
	CreatedBy  uuid.UUID  `gorm:"type:uuid;not null;index" json:"created_by"`
	ResolvedBy *uuid.UUID `gorm:"type:uuid;index" json:"resolved_by,omitempty"`
	ResolvedAt *time.Time `json:"resolved_at,omitempty"`
	CreatedAt  time.Time  `json:"created_at"`
	UpdatedAt  time.Time  `json:"updated_at"`
}

func (DocumentCommentThread) TableName() string { return "document_comment_threads" }

type DocumentComment struct {
	ID              uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ThreadID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"thread_id"`
	DocumentID      uuid.UUID  `gorm:"type:uuid;not null;index" json:"document_id"`
	ParentCommentID *uuid.UUID `gorm:"type:uuid;index" json:"parent_comment_id,omitempty"`
	Body            string     `gorm:"type:text;not null" json:"body"`
	CreatedBy       uuid.UUID  `gorm:"type:uuid;not null;index" json:"created_by"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

func (DocumentComment) TableName() string { return "document_comments" }
