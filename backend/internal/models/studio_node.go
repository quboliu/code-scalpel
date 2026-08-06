package models

import (
	"time"

	"github.com/google/uuid"
)

// StudioNode kinds: a node is either an organizing folder, or a leaf that
// references an underlying draft (a Document or a DiagramSet).
const (
	StudioNodeKindFolder   = "folder"
	StudioNodeKindDocument = "document"
	StudioNodeKindDiagram  = "diagram"
)

// StudioNode is one entry in a user's Studio workspace tree — a per-user folder
// hierarchy overlaid on existing documents & diagram_sets. Folders give
// structure; document/diagram nodes point (via RefID) at the underlying draft.
//
// Ownership is the authorization truth source: every node belongs to exactly
// one owner and the tree is private (no visibility column). The frontend reads
// the flat list and rebuilds the tree from ParentID.
type StudioNode struct {
	ID uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	// OwnerID + ParentID form the composite index used for tree traversal; the
	// leading OwnerID column also serves owner-scoped list queries.
	OwnerID  uuid.UUID  `gorm:"type:uuid;not null;index:idx_studio_nodes_owner_parent,priority:1" json:"owner_id"`
	ParentID *uuid.UUID `gorm:"type:uuid;index:idx_studio_nodes_owner_parent,priority:2" json:"parent_id"`
	// Kind is one of folder | document | diagram.
	Kind string `gorm:"size:16;not null" json:"kind"`
	Name string `gorm:"size:512;not null" json:"name"`
	// RefID points at the underlying draft: documents.id when Kind=document,
	// diagram_sets.id when Kind=diagram, NULL for folders.
	RefID *uuid.UUID `gorm:"type:uuid;index:idx_studio_nodes_ref" json:"ref_id"`
	// Engine is set only for Kind=diagram (mermaid|d2|markmap|graphviz|plantuml|
	// excalidraw|drawio); empty otherwise.
	Engine    string    `gorm:"size:32" json:"engine,omitempty"`
	SortOrder int       `gorm:"not null;default:0" json:"sort_order"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// TableName returns the table name for StudioNode.
func (StudioNode) TableName() string {
	return "studio_nodes"
}
