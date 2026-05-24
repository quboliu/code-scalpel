package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// ProjectSpaceCollabDoc stores the Yjs binary snapshot for a single Space
// item that is being collaboratively edited via the Hocuspocus sidecar.
//
// task 202605241047-space-storage-m2-collab. One row per Space item; the
// document state is the Yjs encoded update buffer. When the Hocuspocus
// sidecar debounces (default 3 s / 64 KB), it pushes the latest state
// here and we may also derive a markdown revision (writes go through the
// existing project_space_revisions table so the version chain stays
// authoritative).
type ProjectSpaceCollabDoc struct {
	// ItemID is both the primary key and the document name negotiated
	// between the Yjs client and Hocuspocus — keeps the sidecar from
	// having to maintain its own ID space.
	ItemID             uuid.UUID  `gorm:"type:uuid;primaryKey" json:"item_id"`
	ProjectID          uuid.UUID  `gorm:"type:uuid;not null;index" json:"project_id"`
	YDocSnapshot       []byte     `gorm:"type:bytea" json:"-"`
	SnapshotRevisionID *uuid.UUID `gorm:"type:uuid;index" json:"snapshot_revision_id,omitempty"`
	// UpdateCount is the number of CRDT updates accumulated since the
	// last snapshot — surfaces in observability so we can see whether
	// debounce is firing too rarely (large value) or too often (1, 1, 1).
	UpdateCount int64          `gorm:"not null;default:0" json:"update_count"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

func (ProjectSpaceCollabDoc) TableName() string {
	return "project_space_collab_docs"
}
