package models

import (
	"time"

	"github.com/google/uuid"
)

// CardDeck defines a configurable agent task — both analysis and generation
// cards share the same model, differing only in configuration.
type CardDeck struct {
	ID                uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Slug              string     `gorm:"size:100;not null;uniqueIndex" json:"slug"`
	Name              string     `gorm:"size:255;not null" json:"name"`
	Description       string     `gorm:"type:text" json:"description,omitempty"`
	Category          string     `gorm:"size:32;not null;default:'analysis';index" json:"category"`             // analysis, generation, custom
	ExecutionMode     string     `gorm:"size:20;not null;default:'strategy'" json:"execution_mode"`             // strategy, freeform
	AllowedTools      string     `gorm:"type:jsonb;not null;default:'[]'" json:"allowed_tools"`                 // tool name whitelist, ["*"] = all
	Steps             string     `gorm:"type:jsonb;not null;default:'[]'" json:"steps"`                         // StrategyStep[] JSON
	SynthesisPrompt   string     `gorm:"type:text" json:"synthesis_prompt,omitempty"`
	OutputFormat      string     `gorm:"size:32;not null;default:'markdown_report'" json:"output_format"`       // markdown_report, artifact
	DiagramSetID        *uuid.UUID  `gorm:"type:uuid;column:diagram_set_id" json:"diagram_set_id,omitempty"`
	DiagramSet          *DiagramSet `gorm:"foreignKey:DiagramSetID" json:"-"`
	DiagramSetVersionID *uuid.UUID  `gorm:"type:uuid;column:diagram_set_version_id" json:"diagram_set_version_id,omitempty"`
	ModelProvider     string     `gorm:"size:64" json:"model_provider,omitempty"`
	ModelName         string     `gorm:"size:128" json:"model_name,omitempty"`
	Visibility        string     `gorm:"size:32;not null;default:'system';index" json:"visibility"`             // system, public, private
	OwnerID           *uuid.UUID `gorm:"type:uuid" json:"owner_id,omitempty"`
	Owner             *User      `gorm:"foreignKey:OwnerID" json:"-"`
	Status            string     `gorm:"size:32;not null;default:'active';index" json:"status"`                 // active, draft, archived
	Icon              string     `gorm:"size:64" json:"icon,omitempty"`                                         // lucide icon name
	Color             string     `gorm:"size:32" json:"color,omitempty"`                                        // tailwind color key
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

// TableName returns the table name for CardDeck model.
func (CardDeck) TableName() string {
	return "card_decks"
}

// Card deck categories.
const (
	CardDeckCategoryAnalysis   = "analysis"
	CardDeckCategoryGeneration = "generation"
	CardDeckCategoryCustom     = "custom"
)

// Card deck execution modes.
const (
	CardDeckModeStrategy = "strategy"
	CardDeckModeFreeform = "freeform"
)

// Card deck output formats.
const (
	CardDeckOutputReport   = "markdown_report"
	CardDeckOutputArtifact = "artifact"
)

// Card deck visibility.
const (
	CardDeckVisibilitySystem  = "system"
	CardDeckVisibilityPublic  = "public"
	CardDeckVisibilityPrivate = "private"
)

// Card deck statuses.
const (
	CardDeckStatusActive   = "active"
	CardDeckStatusDraft    = "draft"
	CardDeckStatusArchived = "archived"
)
