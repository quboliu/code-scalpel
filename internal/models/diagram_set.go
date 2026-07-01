package models

import (
	"time"

	"github.com/google/uuid"
	"github.com/pgvector/pgvector-go"
)

// DiagramSourceKind describes how a DiagramSet was created.
type DiagramSourceKind string

const (
	DiagramSourceBuiltin     DiagramSourceKind = "builtin"
	DiagramSourceUser        DiagramSourceKind = "user"
	DiagramSourceAIGenerated DiagramSourceKind = "ai_generated"
)

// DiagramTagNamespace separates LLM-derived tags from user-curated tags so
// re-indexing never clobbers human input.
type DiagramTagNamespace string

const (
	DiagramTagAuto DiagramTagNamespace = "auto"
	DiagramTagUser DiagramTagNamespace = "user"
)

// DiagramEmbeddingKind selects which axis a vector represents.
//
//	content: semantic intent (description + tags + name) — drives "我想画 X" retrieval
//	style:   stylistic fingerprint extracted from source DSL — drives "风格参考某模板" retrieval
type DiagramEmbeddingKind string

const (
	DiagramEmbeddingContent DiagramEmbeddingKind = "content"
	DiagramEmbeddingStyle   DiagramEmbeddingKind = "style"
)

// DiagramThumbnailStatus tracks the lifecycle of a diagram's pre-rendered
// preview thumbnail (task 202605210841). The background ThumbnailRunner
// reconciles rows in `pending`, rendering them to `ready` or `failed`.
type DiagramThumbnailStatus string

const (
	ThumbnailPending DiagramThumbnailStatus = "pending"
	ThumbnailReady   DiagramThumbnailStatus = "ready"
	ThumbnailFailed  DiagramThumbnailStatus = "failed"
)

// DiagramSet is one reusable diagram template, persistable user creation or
// AI-generated artifact. The source string is the engine DSL itself.
//
// Fields with `// merge:` comments were added as part of the templates →
// diagram-sets fusion (task 202605182307). See tasks for the mapping
// rules; in short:
//   - Slug / Status / Summary / CategoryID / OwnerID / LatestVersionNo
//     mirror the deprecated `templates` table so the legacy Template-based
//     features (versioning, codeset binding, categories, doc-links) can hang
//     on diagram_sets without losing semantics.
type DiagramSet struct {
	ID     uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Name   string    `gorm:"size:255;not null" json:"name"`
	Engine string    `gorm:"size:32;not null;index:idx_diagram_sets_engine" json:"engine"`
	Source string    `gorm:"type:text;not null" json:"source"`
	// IR stores the canonical Semantic IR JSON for engines rendered from IR
	// (drawio Phase 1). Source remains the derived render cache.
	IR          *string `gorm:"type:jsonb" json:"ir,omitempty"`
	Description string  `gorm:"type:text" json:"description,omitempty"`
	// Thumbnail holds the MinIO object key of the pre-rendered preview
	// (e.g. "diagram-thumbnails/<id>.svg"), not a browser URL. The public
	// DTO converts it to a proxy URL. Empty until the renderer succeeds.
	Thumbnail string `gorm:"size:512" json:"thumbnail,omitempty"`
	// ThumbnailStatus drives the background thumbnail reconciler (task
	// 202605210841). New / updated rows are set to 'pending'; the runner
	// flips them to 'ready' or 'failed'. Indexed for the reconciler scan.
	ThumbnailStatus DiagramThumbnailStatus `gorm:"size:16;not null;default:'pending';index:idx_diagram_sets_thumb_status" json:"thumbnail_status,omitempty"`
	Author          string                 `gorm:"size:255" json:"author,omitempty"`
	// SourceKind is only a provenance marker (builtin / user / ai_generated).
	// ADR 0019 S3: it must not participate in visibility decisions.
	SourceKind DiagramSourceKind `gorm:"size:32;not null;default:'user';index:idx_diagram_sets_source_kind" json:"source_kind"`

	// merge: short list-card summary (≤200 chars; falls back to first line of Description)
	Summary string `gorm:"type:text" json:"summary,omitempty"`
	// merge: stable slug for deep links / URL refs; unique across all diagrams.
	// Nullable because PG UNIQUE allows multiple NULLs but not multiple empty
	// strings; using *string lets callers omit slug without colliding. Writers
	// must convert "" → nil before save. (task 202605190202)
	Slug *string `gorm:"size:255;uniqueIndex:idx_diagram_sets_slug;default:NULL" json:"slug,omitempty"`
	// merge: lifecycle status. builtin defaults to 'active'; user-created start 'draft'
	Status string `gorm:"size:32;not null;default:'active';index:idx_diagram_sets_status" json:"status"`
	// merge: real ownership FK. ADR 0019 S1：owner NOT NULL 收敛，builtin = 平台账户持有
	// （废除 owner_id NULL 表 builtin 的旧语义）。NOT NULL 约束由 assetcore 迁移加，
	// 故 gorm tag 不写 not null（避免 AutoMigrate 在回填前对存量 NULL 报错）。
	OwnerID uuid.UUID `gorm:"type:uuid;index:idx_diagram_sets_owner" json:"owner_id"`
	// Visibility is the sole community visibility flag for DiagramSet.
	// source_kind is provenance only and must not be used for visibility.
	Visibility Visibility `gorm:"size:16;not null;default:'private';index:idx_diagram_sets_visibility" json:"visibility"`
	// merge: category grouping for browsing UIs
	CategoryID *uuid.UUID          `gorm:"type:uuid;index:idx_diagram_sets_category" json:"category_id,omitempty"`
	Category   *DiagramSetCategory `gorm:"foreignKey:CategoryID" json:"-"`
	// merge: pointer to latest version_no in diagram_set_versions
	LatestVersionNo int `gorm:"not null;default:1" json:"latest_version_no"`
	// PublishedVersionID points to the frozen public frame. NULL means unpublished.
	PublishedVersionID *uuid.UUID `gorm:"type:uuid;index:idx_diagram_sets_published_version" json:"published_version_id,omitempty"`

	// ForkedFromID 记录 fork 血缘：fork 后断开上游联动，不做双向同步。
	// NULL 表示非 fork（原创或直接创建）。只在 fork 时写入，写后不可更改。
	// task 202606012000-phase-b-asset-modules（market fork 功能）。
	ForkedFromID *uuid.UUID `gorm:"type:uuid;index:idx_diagram_sets_forked_from" json:"forked_from_id,omitempty"`

	// BoundDiagramTemplateVersionID 绑定的图范式版本 ID（ADR 0014 §一 §6）。
	// NULL 表示未绑定；绑定时强校验引擎一致（DiagramSet.Engine == DiagramTemplate.Engine）。
	// task 202606012100-phase-c-aggregation（Slice 3 绑定 + 消费 + 防漂移）。
	// Reference（借用）可指向他人的 public 图范式版本（ADR 0013 双轨之一），
	// 与 owned/system 绑定共用本列；语义差异（跟随上游 vs 自有）由 service 按 owner 推导。
	BoundDiagramTemplateVersionID *uuid.UUID `gorm:"type:uuid;index:idx_diagram_sets_bound_paradigm_version" json:"bound_diagram_template_version_id,omitempty"`

	// 借用图范式的 body 快照（Reference 兜底，ADR 0013「跟随上游」+ Q3 决策）。
	// 在 set/upgrade 绑定时同步写入命中版本的 BodyMarkdown / Engine / VersionNo。
	// 上游 public 范式被撤回（unpublish）或删除后，live 查不到时回落该快照生成，
	// 不中断创作；同时图详情提示「上游已撤回，停留在 v{n}」。
	// task 202606021800-market-reference-diagram-paradigm。
	BoundParadigmBodySnapshot      string `gorm:"type:text" json:"-"`
	BoundParadigmSnapshotEngine    string `gorm:"type:varchar(32)" json:"-"`
	BoundParadigmSnapshotVersionNo *int   `gorm:"" json:"bound_paradigm_snapshot_version_no,omitempty"`

	// 非持久化：owner-only 信号，由 service 按「已发布版本内容 vs 当前 source」算出
	// （不依赖 latest_version_no，因 Update 改主表 source 不 bump 版本号）。
	// 公共/非 owner 视图恒 false，不泄漏「作者有未发布草稿」。
	HasUnpublishedChanges bool `gorm:"-" json:"-"`

	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`

	Tags       []DiagramTag        `gorm:"foreignKey:DiagramID;constraint:OnDelete:CASCADE" json:"tags,omitempty"`
	Embeddings []DiagramEmbedding  `gorm:"foreignKey:DiagramID;constraint:OnDelete:CASCADE" json:"-"`
	Versions   []DiagramSetVersion `gorm:"foreignKey:DiagramSetID;constraint:OnDelete:CASCADE" json:"-"`
}

func (DiagramSet) TableName() string { return "diagram_sets" }

// DiagramTag carries one tag in a given namespace. Locked tags survive re-indexing.
type DiagramTag struct {
	DiagramID uuid.UUID           `gorm:"type:uuid;primaryKey" json:"diagram_id"`
	Namespace DiagramTagNamespace `gorm:"size:16;primaryKey" json:"namespace"`
	Tag       string              `gorm:"size:64;primaryKey" json:"tag"`
	Weight    float32             `gorm:"default:1.0" json:"weight"`
	Locked    bool                `gorm:"default:false" json:"locked"`
}

func (DiagramTag) TableName() string { return "diagram_tags" }

// DiagramEmbedding holds one (kind, model) vector for a diagram. Multiple kinds
// per diagram are expected (typically content + style). Model is stored so
// re-indexing under a new embedding model leaves old vectors retrievable.
type DiagramEmbedding struct {
	DiagramID uuid.UUID            `gorm:"type:uuid;primaryKey" json:"diagram_id"`
	Kind      DiagramEmbeddingKind `gorm:"size:16;primaryKey" json:"kind"`
	Model     string               `gorm:"size:64;primaryKey" json:"model"`
	Dim       int                  `gorm:"not null" json:"dim"`
	// Column type is "vector" (no dim) at AutoMigrate time; the actual width is
	// aligned to cfg.Embedding.Dimensions at server startup by ensureVectorDim
	// in cmd/server/main.go. Keeping the GORM tag dim-less lets us switch
	// embedding providers (whose native dims differ — 1536/1024/2048/...) by
	// changing only EMBEDDING_DIMENSIONS env, no schema migration file needed.
	Vector    pgvector.Vector `gorm:"type:vector" json:"-"`
	IndexedAt time.Time       `gorm:"autoCreateTime" json:"indexed_at"`
}

func (DiagramEmbedding) TableName() string { return "diagram_embeddings" }
