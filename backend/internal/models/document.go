package models

import (
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

const (
	DocumentVisibilityPrivate = "private"
	DocumentVisibilityPublic  = "public"
)

var (
	ErrDocumentOwnerRequired     = errors.New("document owner_id is required")
	ErrDocumentVisibilityInvalid = errors.New("document visibility must be private or public")
)

// Document represents an editable document inside a DocumentCollection.
// Content is stored as Plate-compatible JSON in a jsonb column.
type Document struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	CollectionID uuid.UUID `gorm:"type:uuid;not null;index" json:"collection_id"`
	// ADR 0019 S2：Document owner 直挂。NOT NULL 约束由 assetcore step03 在回填后
	// ALTER，gorm tag 不写 not null，避免 AutoMigrate 早于数据迁移时卡住存量行。
	OwnerID     uuid.UUID  `gorm:"type:uuid;index" json:"owner_id"`
	Visibility  string     `gorm:"size:16;default:'private';index" json:"visibility"`
	ParentID    *uuid.UUID `gorm:"type:uuid;index" json:"parent_id,omitempty"`
	Title       string     `gorm:"size:512;not null" json:"title"`
	Icon        string     `gorm:"size:32" json:"icon,omitempty"`
	Tags        string     `gorm:"type:jsonb;not null;default:'[]'" json:"tags"`
	Content     string     `gorm:"type:jsonb;not null;default:'{}'" json:"content"`
	Markdown    string     `gorm:"type:text" json:"markdown,omitempty"`
	Framework   string     `gorm:"type:text" json:"framework,omitempty"`
	Attachments string     `gorm:"type:jsonb;not null;default:'{}'" json:"attachments"`
	// BoundTemplateVersionID 是 Document 当前应遵循的写作范式版本（前瞻声明）；
	// 不等于 DocumentRevision.DocumentTemplateVersionID，后者记录每一帧历史。
	BoundTemplateVersionID *uuid.UUID `gorm:"type:uuid;index" json:"bound_template_version_id,omitempty"`
	// CurrentRevisionID points at the latest document_revisions row for
	// Workbench Doc / Doc Creation flows. Legacy documents may have this nil
	// until they are first edited through /doc-creation.
	CurrentRevisionID *uuid.UUID `gorm:"type:uuid;index" json:"current_revision_id,omitempty"`
	// PublishedRevisionID points at the immutable revision exposed to public
	// readers. NULL means the document is private/unpublished.
	PublishedRevisionID *uuid.UUID `gorm:"type:uuid;index:idx_documents_published_revision" json:"published_revision_id,omitempty"`
	// Fork source fields support "save old revision as new document" without
	// introducing same-document branching.
	ForkedFromID        *uuid.UUID `gorm:"type:uuid;index" json:"forked_from_id,omitempty"`
	ForkedFromVersionID *uuid.UUID `gorm:"type:uuid;index" json:"forked_from_version_id,omitempty"`
	// SourceSpaceItemID 是按需提升（promote）语义：若本 Document 是从某个
	// ProjectSpaceItem 提升而来，此字段记录溯源 SpaceItem 的 ID。
	// task 202606012200-phase-c2-promote（Phase C2 按需提升）。
	SourceSpaceItemID *uuid.UUID `gorm:"type:uuid;index" json:"source_space_item_id,omitempty"`
	SortOrder         int        `gorm:"not null;default:0" json:"sort_order"`
	WordCount         int        `gorm:"not null;default:0" json:"word_count"`
	IsArchived        bool       `gorm:"not null;default:false;index" json:"is_archived"`
	// Task 202605240500-doc-collections-pr2：置顶 doc 排在列表前
	IsPinned  bool      `gorm:"not null;default:false;index" json:"is_pinned"`
	CreatedBy uuid.UUID `gorm:"type:uuid;not null;index" json:"created_by"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`

	// HasUnpublishedChanges is populated by API services after loading the
	// published revision snapshot. It is not persisted because it depends on
	// comparing live markdown with the published snapshot.
	HasUnpublishedChanges bool `gorm:"-" json:"-"`
}

// TableName returns the table name for Document.
func (Document) TableName() string {
	return "documents"
}

// BeforeCreate keeps the ADR 0019 asset invariant at the model boundary:
// Document owner_id is the authorization truth source and must never be the
// Go zero UUID. created_by is audit-only and cannot stand in for ownership.
func (d *Document) BeforeCreate(tx *gorm.DB) error {
	if d.OwnerID == uuid.Nil {
		return ErrDocumentOwnerRequired
	}
	if d.Visibility == "" {
		d.Visibility = DocumentVisibilityPrivate
	}
	if d.Visibility != DocumentVisibilityPrivate && d.Visibility != DocumentVisibilityPublic {
		return ErrDocumentVisibilityInvalid
	}
	return nil
}
