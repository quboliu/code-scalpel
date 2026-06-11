package models

import (
	"time"

	"github.com/google/uuid"
)

// DiagramTemplate 是引擎绑定的图范式实体（ADR 0014 §一）。
// engine 必填，决定范式的能力边界与防漂移声明。
// 不复用 DocumentTemplate 表——图有 engine + 视觉维度，与文档行文方法论正交。
const (
	// 可见性二元收敛：平台内置 = public + 平台账户持有。
	DiagramTemplateVisibilityPrivate = "private"
	DiagramTemplateVisibilityPublic  = "public"

	DiagramTemplateStatusActive   = "active"
	DiagramTemplateStatusDraft    = "draft"
	DiagramTemplateStatusArchived = "archived"
)

// DiagramTemplate 图范式头表。
// engine 字段必填（engine-bound 是硬维度，图范式无引擎特化无意义）。
type DiagramTemplate struct {
	ID          uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Slug        string    `gorm:"size:160;not null;uniqueIndex" json:"slug"`
	Name        string    `gorm:"size:255;not null" json:"name"`
	Description string    `gorm:"type:text" json:"description,omitempty"`
	// Engine 是图范式的核心维度，必填；驱动选源校验（同引擎强校验）与防漂移声明。
	// 取值与 DiagramSet.Engine 对齐（mermaid / graphviz / d2 / drawio 等）。
	Engine  string    `gorm:"size:64;not null;index:idx_diagram_templates_engine" json:"engine"`
	OwnerID uuid.UUID `gorm:"type:uuid;index" json:"owner_id"` // ADR 0019 S1：NOT NULL 收敛，builtin=平台账户持有

	Visibility string `gorm:"size:32;not null;default:'public';index" json:"visibility"`
	// DefaultVersionID 指向编辑态默认版本，由 SetDefault 操作更新。
	DefaultVersionID *uuid.UUID `gorm:"type:uuid" json:"default_version_id,omitempty"`
	// PublishedVersionID points to the frozen public frame. NULL means unpublished.
	PublishedVersionID *uuid.UUID `gorm:"type:uuid" json:"published_version_id,omitempty"`
	// ForkedFromTemplateID 记录 fork 血缘：fork 后断开上游联动，不做双向同步。
	// NULL 表示非 fork（原创或蒸馏）；fork 时只写入，写后不可更改。
	// Slice 4 market fork（ADR 0014 §一 §3）：只允许 fork public/system 图范式；
	// 同引擎复制默认版本 body 为 v1，新建 owned private 图范式。
	ForkedFromTemplateID *uuid.UUID `gorm:"type:uuid;index:idx_diagram_templates_forked_from" json:"forked_from_template_id,omitempty"`
	Status               string     `gorm:"size:32;not null;default:'active';index" json:"status"`
	CreatedAt            time.Time  `json:"created_at"`
	UpdatedAt            time.Time  `json:"updated_at"`
}

func (DiagramTemplate) TableName() string { return "diagram_templates" }

// DiagramTemplateVersion 存储图范式版本内容，内容为 body_markdown 真源（五分节）。
// 五分节：① 画到什么程度（本引擎能力下）② 配色风格（本引擎）③ 结构/布局风格（本引擎）
//
//	④ 绑定引擎 + 能力边界/防漂移声明 ⑤ Agent 元信息。
//
// paradigm_json 为可选逃生窗，schema_version 做加法演进。
type DiagramTemplateVersion struct {
	ID         uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	TemplateID uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_diagram_template_versions_template_version,priority:1" json:"template_id"`
	VersionNo  int       `gorm:"not null;uniqueIndex:idx_diagram_template_versions_template_version,priority:2" json:"version_no"`
	// BodyMarkdown 是五分节 Markdown 真源。
	BodyMarkdown string `gorm:"type:text;not null" json:"body_markdown"`
	// SchemaVersion 是 paradigm_json 存储协议版本（0 = 旧 markdown-only 兼容哨兵）。
	SchemaVersion int `gorm:"not null;default:0" json:"schema_version"`
	// ParadigmJSON 可选的结构化范式 JSON 逃生窗（jsonb，默认空对象）。
	ParadigmJSON string `gorm:"type:jsonb;not null;default:'{}'" json:"paradigm_json"`
	// SampleContext 记录蒸馏/创建的溯源元信息（source_diagram_ids、goal、model 等）。
	SampleContext string     `gorm:"type:jsonb;not null;default:'{}'" json:"sample_context"`
	Status        string     `gorm:"size:32;not null;default:'active';index" json:"status"`
	CreatedBy     *uuid.UUID `gorm:"type:uuid;index" json:"created_by,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

func (DiagramTemplateVersion) TableName() string { return "diagram_template_versions" }
