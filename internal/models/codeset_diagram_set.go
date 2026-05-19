package models

import (
	"time"

	"github.com/google/uuid"
)

// CodesetDiagramSet binds a Project (codeset) to a DiagramSet so the codeset
// workspace can pull templates. Replaces the legacy CodesetTemplate binding
// (task 202605182307).
//
// During the deprecation window both tables are kept; the workspace UI reads
// from both and merges by binding id, sorted by created_at desc.
type CodesetDiagramSet struct {
	ID             uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID      uuid.UUID  `gorm:"type:uuid;not null;index:idx_cds_project_diagram,unique" json:"project_id"`
	DiagramSetID   uuid.UUID  `gorm:"type:uuid;not null;index:idx_cds_project_diagram,unique" json:"diagram_set_id"`
	VersionID      *uuid.UUID `gorm:"type:uuid" json:"version_id,omitempty"`
	UserID         uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
	BindingType    string     `gorm:"type:varchar(32);default:'manual'" json:"binding_type"`
	Description    string     `gorm:"type:text;default:''" json:"description"`
	Tags           string     `gorm:"type:jsonb;default:'[]'" json:"tags"`
	RelevanceScore *float64   `gorm:"type:numeric(5,2)" json:"relevance_score,omitempty"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`

	Project    *Project           `gorm:"foreignKey:ProjectID" json:"-"`
	DiagramSet *DiagramSet        `gorm:"foreignKey:DiagramSetID" json:"-"`
	Version    *DiagramSetVersion `gorm:"foreignKey:VersionID" json:"-"`
}

func (CodesetDiagramSet) TableName() string {
	return "codeset_diagram_sets"
}
