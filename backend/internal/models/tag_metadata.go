package models

import (
	"time"

	"github.com/google/uuid"
)

// TagMetadata 给 documents.tags 里的字符串标签挂上 namespace / color / 描述等
// 元信息。Task 202605240500-doc-collections-pr2 引入：
//
//   - documents.tags 仍是 jsonb string[]（PR1 兼容，零数据迁移）；标签 name
//     是「事实存在」的来源，TagMetadata 是「可选元信息」
//   - LEFT JOIN：listTags 时按 tag 名 left join 元信息，无对应行时前端 fallback
//     到 hash 配色 + namespace='user'
//   - rename：UPDATE tag_metadata SET name=new；同时事务内批量 UPDATE documents
//     的 tags jsonb 替换字面
//   - delete：DELETE tag_metadata；同时从所有 documents.tags 数组中移除该字面
//   - merge a→b：把 a 改名为 b（去重），删 a 的 metadata
//   - auto-tag：AI 写入时 upsert (name, namespace='auto', color=null)
//
// Name 是 PK——一个 collection 内 tag 名应唯一；跨 collection 共享 metadata
// （未来如需 per-collection 配色再加 collection_id 列）。
type TagMetadata struct {
	Name        string    `gorm:"primaryKey;size:50" json:"name"`
	Namespace   string    `gorm:"size:20;not null;default:user;index" json:"namespace"` // 'user' | 'auto'
	Color       string    `gorm:"size:32" json:"color,omitempty"`                       // 'hsl(180 55% 92%)' 或 hex，空=fallback hash
	Description string    `gorm:"type:text" json:"description,omitempty"`
	CreatedBy   uuid.UUID `gorm:"type:uuid" json:"created_by"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// TableName 显式指定，避免被 GORM 复数化为奇怪的形式。
func (TagMetadata) TableName() string {
	return "tag_metadata"
}

// TagNamespace 常量枚举供 service / seed 使用。
const (
	TagNamespaceUser = "user"
	TagNamespaceAuto = "auto"
)
