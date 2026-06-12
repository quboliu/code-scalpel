package models

import (
	"time"

	"github.com/google/uuid"
)

// GraphMapTile 是地图分发瓦片（ADR 0023 / 设计 D6）。payload 为 proto MapTile 序列化
// 后的 bytea。主键五元组 (project_id, layout_version, lod, cell_x, cell_y)；整套瓦片
// 产完后原子切版本指针（GraphMapVersion），旧版本瓦片回收。
type GraphMapTile struct {
	ProjectID     uuid.UUID `gorm:"type:uuid;primaryKey" json:"project_id"`
	LayoutVersion string    `gorm:"size:128;primaryKey" json:"layout_version"`
	LOD           int32     `gorm:"column:lod;primaryKey" json:"lod"`
	CellX         int32     `gorm:"column:cell_x;primaryKey" json:"cell_x"`
	CellY         int32     `gorm:"column:cell_y;primaryKey" json:"cell_y"`
	Payload       []byte    `gorm:"type:bytea;not null" json:"-"`
	CreatedAt     time.Time `json:"created_at"`
}

// TableName 固定表名。
func (GraphMapTile) TableName() string { return "graph_map_tiles" }

// GraphMapManifest 是一张地图的总清单（D6），payload 为 proto MapManifest 序列化 bytea。
type GraphMapManifest struct {
	ProjectID      uuid.UUID `gorm:"type:uuid;primaryKey" json:"project_id"`
	LayoutVersion  string    `gorm:"size:128;primaryKey" json:"layout_version"`
	Payload        []byte    `gorm:"type:bytea;not null" json:"-"`
	NodeCount      int32     `json:"node_count"`
	FileCount      int32     `json:"file_count"`
	CommunityCount int32     `json:"community_count"`
	CreatedAt      time.Time `json:"created_at"`
}

// TableName 固定表名。
func (GraphMapManifest) TableName() string { return "graph_map_manifests" }

// GraphMapVersion 是某项目当前对外可见的地图版本指针（D6 原子切版本）。
// 产线写完整套瓦片 + manifest 后，在同一事务里把 ActiveVersion 指向新版本并回收旧版。
type GraphMapVersion struct {
	ProjectID     uuid.UUID `gorm:"type:uuid;primaryKey" json:"project_id"`
	ActiveVersion string    `gorm:"size:128;not null" json:"active_version"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// TableName 固定表名。
func (GraphMapVersion) TableName() string { return "graph_map_versions" }
