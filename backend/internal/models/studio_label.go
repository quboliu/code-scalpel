package models

import (
	"time"

	"github.com/google/uuid"
)

// StudioLabel 是 Studio 的「用户级标签」——owner-scoped 的轻量组织维度（无文件夹）。
//
// Task 202606010014-studio-user-creation-home / S7：
//   - 每个标签属于一个 owner，(owner_id, name) 唯一（同一用户内标签名不重复）。
//   - 成员关系**每类型一张 join 表**（LabelDiagramSet / LabelDocument），保留外键
//     完整性，不上多态 FK；attach 时校验 label.owner 与 asset.owner 一致。
//   - **不复用** TagMetadata（Name 全局 PK，非 owner-scoped，语义不同）。
type StudioLabel struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	OwnerID   uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_studio_labels_owner_name" json:"owner_id"`
	Name      string    `gorm:"size:64;not null;uniqueIndex:idx_studio_labels_owner_name" json:"name"`
	Color     string    `gorm:"size:32" json:"color,omitempty"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName 显式指定，避免 GORM 复数化歧义。
func (StudioLabel) TableName() string {
	return "studio_labels"
}

// LabelDiagramSet 是「标签 ↔ 图集」成员关系（复合主键）。
type LabelDiagramSet struct {
	LabelID      uuid.UUID `gorm:"type:uuid;primaryKey" json:"label_id"`
	DiagramSetID uuid.UUID `gorm:"type:uuid;primaryKey" json:"diagram_set_id"`
	CreatedAt    time.Time `json:"created_at"`
}

// TableName 显式指定。
func (LabelDiagramSet) TableName() string {
	return "label_diagram_sets"
}

// LabelDocument 是「标签 ↔ 文档」成员关系（复合主键）。
type LabelDocument struct {
	LabelID    uuid.UUID `gorm:"type:uuid;primaryKey" json:"label_id"`
	DocumentID uuid.UUID `gorm:"type:uuid;primaryKey" json:"document_id"`
	CreatedAt  time.Time `json:"created_at"`
}

// TableName 显式指定。
func (LabelDocument) TableName() string {
	return "label_documents"
}
