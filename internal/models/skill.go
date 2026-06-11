package models

import (
	"time"

	"github.com/google/uuid"
)

// Skill is the unified, first-class "capability unit" of the product. It
// subsumes the former CardDeck, the builtin Go Strategy registry, the
// file-based SkillDefinition (SKILL.md) and the document-extraction workflows
// into one model (task 202605200632-unify-skill-set).
//
// A skill is identified by `slug`, carries a `prompt`, an `allowed_tools`
// whitelist and — in strategy mode — an ordered list of `steps`. Its
// `target_type` declares what kind of object it operates on (a code project
// or a document), which decouples the skill from any single object type.
type Skill struct {
	ID                  uuid.UUID   `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Slug                string      `gorm:"size:100;not null;uniqueIndex" json:"slug"`
	Name                string      `gorm:"size:255;not null" json:"name"`
	Description         string      `gorm:"type:text" json:"description,omitempty"`
	Namespace           string      `gorm:"size:32;not null;default:'code';index" json:"namespace"`          // doc, common, code, draw, system
	Category            string      `gorm:"size:32;not null;default:'analysis';index" json:"category"`       // analysis, generation, exploration, custom
	TargetType          string      `gorm:"size:32;not null;default:'codeset';index" json:"target_type"`     // codeset, document
	ExecutionMode       string      `gorm:"size:20;not null;default:'strategy'" json:"execution_mode"`       // strategy, freeform
	AllowedTools        string      `gorm:"type:jsonb;not null;default:'[]'" json:"allowed_tools"`           // tool name whitelist, ["*"] = all
	Steps               string      `gorm:"type:jsonb;not null;default:'[]'" json:"steps"`                   // StrategyStep[] JSON
	Prompt              string      `gorm:"type:text" json:"prompt,omitempty"`                               // strategy: synthesis prompt; freeform/document: system prompt
	Config              string      `gorm:"type:jsonb;not null;default:'{}'" json:"config"`                  // target_type-specific extras, e.g. {"output_shape":[...]}
	OutputFormat        string      `gorm:"size:32;not null;default:'markdown_report'" json:"output_format"` // markdown_report, artifact
	DiagramSetID        *uuid.UUID  `gorm:"type:uuid;column:diagram_set_id" json:"diagram_set_id,omitempty"`
	DiagramSet          *DiagramSet `gorm:"foreignKey:DiagramSetID" json:"-"`
	DiagramSetVersionID *uuid.UUID  `gorm:"type:uuid;column:diagram_set_version_id" json:"diagram_set_version_id,omitempty"`
	ModelProvider       string      `gorm:"size:64" json:"model_provider,omitempty"`
	ModelName           string      `gorm:"size:128" json:"model_name,omitempty"`
	Visibility          string      `gorm:"size:32;not null;default:'public';index" json:"visibility"` // public, private（平台内置=public+owner=NULL）
	OwnerID             uuid.UUID   `gorm:"type:uuid" json:"owner_id"`                                 // ADR 0019 S1：NOT NULL 收敛，builtin=平台账户持有
	ForkedFromID        *uuid.UUID  `gorm:"type:uuid;index" json:"forked_from_id,omitempty"`

	Owner *User `gorm:"foreignKey:OwnerID" json:"-"`
	// ProjectID 记录该技能副本所归属的代码集项目（projects.id）。
	// 由「把内置技能复制到项目」动作写入；NULL 表示内置技能或无项目归属的全局技能。
	// 仅作归属标记与编辑入口判定，不参与可见性过滤；故只建索引、不加硬外键约束。
	ProjectID *uuid.UUID `gorm:"type:uuid;index" json:"project_id,omitempty"`
	Status    string     `gorm:"size:32;not null;default:'active';index" json:"status"` // active, draft, archived
	Icon      string     `gorm:"size:64" json:"icon,omitempty"`                         // lucide icon name
	Color     string     `gorm:"size:32" json:"color,omitempty"`                        // tailwind color key
	CreatedAt time.Time  `json:"created_at"`
	UpdatedAt time.Time  `json:"updated_at"`
}

// TableName returns the table name for the Skill model.
func (Skill) TableName() string {
	return "skills"
}

// Skill namespaces — product surface/runtime compatibility boundary.
const (
	SkillNamespaceDoc    = "doc"
	SkillNamespaceCommon = "common"
	SkillNamespaceCode   = "code"
	SkillNamespaceDraw   = "draw"
	SkillNamespaceSystem = "system"
)

// Skill categories.
const (
	SkillCategoryAnalysis    = "analysis"
	SkillCategoryGeneration  = "generation"
	SkillCategoryExploration = "exploration"
	SkillCategoryCustom      = "custom"
)

// Skill target types — what kind of object a skill operates on.
const (
	SkillTargetCodeset  = "codeset"
	SkillTargetDocument = "document"
	// SkillTargetDraw 是图引擎专属的 target_type，用于引擎 skill（Engine Skill）。
	// 引擎 skill 存储「如何在某个绘图引擎里机械地正确作图」的机械 how-to，
	// 由 Draw agent 按选定 engine 自动注入 system prompt（消费链路见 ADR 0014 §三）。
	// 具体引擎通过 Config jsonb 字段的 "engine" 键标识，例如 {"engine":"mermaid"}。
	// slug 约定：draw-engine-<engine-name>，如 draw-engine-mermaid。
	//
	// TODO(diagram-paradigm S2): DiagramTemplate 实体在此之上叠加「画什么/风格/边界」，
	// 引擎 skill 只负责「怎么用引擎」机械层。
	SkillTargetDraw = "draw"
)

// Skill execution modes.
const (
	SkillModeStrategy = "strategy"
	SkillModeFreeform = "freeform"
)

// Skill output formats.
const (
	SkillOutputReport   = "markdown_report"
	SkillOutputArtifact = "artifact"
)

// Skill visibility（ADR 0013 Slice 2b 二元收敛：平台内置 = public + owner_id=NULL，
// 不再用 magic "system" 值）。
const (
	SkillVisibilityPublic  = "public"
	SkillVisibilityPrivate = "private"
)

// Skill statuses.
const (
	SkillStatusActive   = "active"
	SkillStatusDraft    = "draft"
	SkillStatusArchived = "archived"
)
