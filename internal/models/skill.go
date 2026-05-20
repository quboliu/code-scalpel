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
	Visibility          string      `gorm:"size:32;not null;default:'system';index" json:"visibility"` // system, public, private
	OwnerID             *uuid.UUID  `gorm:"type:uuid" json:"owner_id,omitempty"`
	Owner               *User       `gorm:"foreignKey:OwnerID" json:"-"`
	Status              string      `gorm:"size:32;not null;default:'active';index" json:"status"` // active, draft, archived
	Icon                string      `gorm:"size:64" json:"icon,omitempty"`                         // lucide icon name
	Color               string      `gorm:"size:32" json:"color,omitempty"`                        // tailwind color key
	CreatedAt           time.Time   `json:"created_at"`
	UpdatedAt           time.Time   `json:"updated_at"`
}

// TableName returns the table name for the Skill model.
func (Skill) TableName() string {
	return "skills"
}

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

// Skill visibility.
const (
	SkillVisibilitySystem  = "system"
	SkillVisibilityPublic  = "public"
	SkillVisibilityPrivate = "private"
)

// Skill statuses.
const (
	SkillStatusActive   = "active"
	SkillStatusDraft    = "draft"
	SkillStatusArchived = "archived"
)
