package models

import (
	"time"

	"github.com/google/uuid"
)

// GraphBookmark stores a per-user, per-project named bookmark on a graph node.
//
// Identity: 同一个用户在同一个项目内对同一个节点（按 qualified_name 唯一识别）只能有一条书签；
// 节点的图节点 id 在重新解析后可能变化，因此用 qualified_name 做语义稳定 key。
//
// 关联：USER 删除时级联删除（CASCADE，gorm 通过 OnDelete tag 表达）；
//      PROJECT 删除时级联删除（同样语义）。
//
// 存储：tags 用 JSON 字符串存以避免 PostgreSQL JSONB 的迁移复杂度；
//      读出后由前端 JSON.parse。
type GraphBookmark struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID    uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_graph_bookmarks_unique;index:idx_graph_bookmarks_user_project,priority:1" json:"user_id"`
	ProjectID uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_graph_bookmarks_unique;index:idx_graph_bookmarks_user_project,priority:2" json:"project_id"`
	NodeQName string    `gorm:"column:node_qname;size:1024;not null;uniqueIndex:idx_graph_bookmarks_unique" json:"node_qname"`
	Label     string    `gorm:"size:512" json:"label,omitempty"`
	Tags      string    `gorm:"type:text;default:'[]'" json:"-"`
	Notes     string    `gorm:"type:text" json:"notes,omitempty"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName returns the GORM table name.
func (GraphBookmark) TableName() string {
	return "graph_bookmarks"
}
