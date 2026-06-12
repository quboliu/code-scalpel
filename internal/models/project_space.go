package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

const (
	SpaceItemTypeFile      = "file"
	SpaceItemTypeDirectory = "directory"

	SpaceFileKindMarkdown   = "markdown"
	SpaceFileKindCSV        = "csv"
	SpaceFileKindGraphviz   = "graphviz"
	SpaceFileKindMermaid    = "mermaid"
	SpaceFileKindDrawio     = "drawio"
	SpaceFileKindExcalidraw = "excalidraw"
	SpaceFileKindD2         = "d2"
	SpaceFileKindImage      = "image"
	SpaceFileKindSVG        = "svg"
	SpaceFileKindUnknown    = "unknown"

	SpaceStorageInline = "inline"
	SpaceStorageObject = "object"

	SpaceVisibilityProject = "project"
	SpaceVisibilityPrivate = "private"

	SpaceSourceManual    = "manual"
	SpaceSourceUpload    = "upload"
	SpaceSourceGenerated = "generated"
	SpaceSourceSystem    = "system"

	SpaceProfileRoleProject = "project_profile"

	SpaceProfileStatusMissing    = "missing"
	SpaceProfileStatusQueued     = "queued"
	SpaceProfileStatusGenerating = "generating"
	SpaceProfileStatusReady      = "ready"
	SpaceProfileStatusFailed     = "failed"

	SpaceTranslationFresh   = "fresh"
	SpaceTranslationStale   = "stale"
	SpaceTranslationMissing = "missing"

	SpaceProfileJobPending    = "pending"
	SpaceProfileJobProcessing = "processing"
	SpaceProfileJobSuccess    = "success"
	SpaceProfileJobFailed     = "failed"

	SpaceProfileTriggerAuto     = "auto"
	SpaceProfileTriggerManual   = "manual"
	SpaceProfileTriggerRecovery = "recovery"

	SpaceProfilePhaseQueued       = "queued"
	SpaceProfilePhaseTools        = "tools"
	SpaceProfilePhaseSynthesizing = "synthesizing"
	SpaceProfilePhasePersisting   = "persisting"
	SpaceProfilePhaseSuccess      = "success"
	SpaceProfilePhaseFailed       = "failed"
	SpaceProfilePhaseSkipped      = "skipped"

	// task 202605240923-space-storage-m1-foundations: CAS blob storage class + lifecycle
	SpaceBlobClassInline = "inline"
	SpaceBlobClassObject = "object"

	SpaceBlobStatePending   = "pending"
	SpaceBlobStateCommitted = "committed"
	SpaceBlobStateOrphaned  = "orphaned"
)

// ProjectSpaceItem stores one file or directory in a project's Space.
type ProjectSpaceItem struct {
	ID                uuid.UUID         `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID         uuid.UUID         `gorm:"type:uuid;not null;index;uniqueIndex:idx_project_space_items_project_path,priority:1" json:"project_id"`
	Project           Project           `gorm:"foreignKey:ProjectID" json:"-"`
	OwnerID           uuid.UUID         `gorm:"type:uuid;not null;index" json:"owner_id"`
	Owner             User              `gorm:"foreignKey:OwnerID" json:"-"`
	ParentID          *uuid.UUID        `gorm:"type:uuid;index" json:"parent_id,omitempty"`
	Parent            *ProjectSpaceItem `gorm:"foreignKey:ParentID" json:"-"`
	Path              string            `gorm:"type:text;not null;uniqueIndex:idx_project_space_items_project_path,priority:2" json:"path"`
	Name              string            `gorm:"size:512;not null" json:"name"`
	ItemType          string            `gorm:"size:32;not null;index" json:"item_type"`
	FileKind          string            `gorm:"size:32;not null;default:'unknown';index" json:"file_kind"`
	MimeType          string            `gorm:"size:128" json:"mime_type,omitempty"`
	Extension         string            `gorm:"size:32;index" json:"extension,omitempty"`
	StorageBackend    string            `gorm:"size:32;not null;default:'inline'" json:"storage_backend"`
	CurrentRevisionID *uuid.UUID        `gorm:"type:uuid" json:"current_revision_id,omitempty"`
	SourceKind        string            `gorm:"size:32;not null;default:'manual';index" json:"source_kind"`
	SourceSessionID   *uuid.UUID        `gorm:"type:uuid;index" json:"source_session_id,omitempty"`
	SourceJobID       *uuid.UUID        `gorm:"type:uuid;index" json:"source_job_id,omitempty"`
	SourceCommitHash  string            `gorm:"size:64" json:"source_commit_hash,omitempty"`
	ProfileRole       string            `gorm:"size:64;index" json:"profile_role,omitempty"`
	ProfileGroupID    *uuid.UUID        `gorm:"type:uuid;index" json:"profile_group_id,omitempty"`
	Locale            string            `gorm:"size:16;index" json:"locale,omitempty"`
	Visibility        string            `gorm:"size:32;not null;default:'project';index" json:"visibility"`
	Metadata          string            `gorm:"type:jsonb;not null;default:'{}'" json:"metadata"`
	// task 202605240923-m1-T1: physical-ID ltree materialized path (1.15.34 form).
	// Maintained in application code alongside Path. GIST index installed by bootstrap.
	PathLtree string `gorm:"type:text" json:"path_ltree,omitempty"`
	// task 202605240923-m1-T1: subtree change counter used as cache key version.
	// Increments on any descendant mutation; do NOT add a unique index.
	SubtreeVersion int64          `gorm:"not null;default:0" json:"subtree_version"`
	CreatedBy      uuid.UUID      `gorm:"type:uuid;not null" json:"created_by"`
	UpdatedBy      uuid.UUID      `gorm:"type:uuid;not null" json:"updated_by"`
	CreatedAt      time.Time      `json:"created_at"`
	UpdatedAt      time.Time      `json:"updated_at"`
	DeletedAt      gorm.DeletedAt `gorm:"index" json:"-"`
}

func (ProjectSpaceItem) TableName() string {
	return "project_space_items"
}

// ProjectSpaceRevision stores immutable content revisions for Space files.
//
// Soft delete: although individual revisions are immutable, when an owning
// item is soft-deleted (or overwritten via rename) we cascade the soft-delete
// to its revisions so they stop counting as live history. The rows remain in
// the table with `deleted_at` set for audit, matching the design intent of
// "soft delete the whole subtree atomically".
type ProjectSpaceRevision struct {
	ID             uuid.UUID        `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ItemID         uuid.UUID        `gorm:"type:uuid;not null;index:idx_project_space_revisions_item_version,priority:1" json:"item_id"`
	Item           ProjectSpaceItem `gorm:"foreignKey:ItemID" json:"-"`
	ProjectID      uuid.UUID        `gorm:"type:uuid;not null;index" json:"project_id"`
	VersionNo      int              `gorm:"not null;index:idx_project_space_revisions_item_version,priority:2" json:"version_no"`
	ContentText    string           `gorm:"type:text" json:"content_text,omitempty"`
	ContentMeta    string           `gorm:"type:jsonb;not null;default:'{}'" json:"content_meta"`
	ObjectKey      string           `gorm:"type:text" json:"object_key,omitempty"`
	SizeBytes      int64            `gorm:"not null;default:0" json:"size_bytes"`
	ChecksumSHA256 string           `gorm:"size:64;not null" json:"checksum_sha256"`
	Encoding       string           `gorm:"size:32;not null;default:'utf-8'" json:"encoding"`
	// task 202605240923-m1-T1: pointer to CAS blob row (nil during dual-write rollback path).
	BlobID *uuid.UUID `gorm:"type:uuid;index" json:"blob_id,omitempty"`
	// task 202605240923-m1-T1: previous revision in the version chain (Git-like CAS parent).
	ParentRevisionID *uuid.UUID     `gorm:"type:uuid;index" json:"parent_revision_id,omitempty"`
	ChangeSummary    string         `gorm:"type:text" json:"change_summary,omitempty"`
	CreatedBy        uuid.UUID      `gorm:"type:uuid;not null" json:"created_by"`
	CreatedAt        time.Time      `json:"created_at"`
	DeletedAt        gorm.DeletedAt `gorm:"index" json:"-"`
}

func (ProjectSpaceRevision) TableName() string {
	return "project_space_revisions"
}

// ProjectSpaceProfileGroup links the localized files that form one logical project profile.
type ProjectSpaceProfileGroup struct {
	ID                uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID         uuid.UUID  `gorm:"type:uuid;not null;uniqueIndex:idx_project_space_profile_group_role,priority:1" json:"project_id"`
	ProfileRole       string     `gorm:"size:64;not null;default:'project_profile';uniqueIndex:idx_project_space_profile_group_role,priority:2" json:"profile_role"`
	ZhItemID          *uuid.UUID `gorm:"type:uuid" json:"zh_item_id,omitempty"`
	EnItemID          *uuid.UUID `gorm:"type:uuid" json:"en_item_id,omitempty"`
	ZhRevisionID      *uuid.UUID `gorm:"type:uuid" json:"zh_revision_id,omitempty"`
	EnRevisionID      *uuid.UUID `gorm:"type:uuid" json:"en_revision_id,omitempty"`
	LatestSessionID   *uuid.UUID `gorm:"type:uuid;index" json:"latest_session_id,omitempty"`
	LatestSourceJobID *uuid.UUID `gorm:"type:uuid;index" json:"latest_source_job_id,omitempty"`
	LatestCommitHash  string     `gorm:"size:64" json:"latest_commit_hash,omitempty"`
	Status            string     `gorm:"size:32;not null;default:'missing';index" json:"status"`
	TranslationStatus string     `gorm:"size:32;not null;default:'missing'" json:"translation_status"`
	ErrorMessage      string     `gorm:"type:text" json:"error_message,omitempty"`
	GeneratedAt       *time.Time `json:"generated_at,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

func (ProjectSpaceProfileGroup) TableName() string {
	return "project_space_profile_groups"
}

// ProjectSpaceProfileJob is the outbox row for automatic profile-card generation.
type ProjectSpaceProfileJob struct {
	ID              uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID       uuid.UUID  `gorm:"type:uuid;not null;index" json:"project_id"`
	Project         Project    `gorm:"foreignKey:ProjectID" json:"-"`
	SourceJobID     uuid.UUID  `gorm:"type:uuid;not null;index" json:"source_job_id"`
	Locale          string     `gorm:"size:16;index" json:"locale,omitempty"`
	DedupeKey       string     `gorm:"size:255;index" json:"dedupe_key,omitempty"`
	IdempotencyKey  string     `gorm:"size:255;not null;uniqueIndex" json:"idempotency_key"`
	Status          string     `gorm:"size:32;not null;default:'pending';index" json:"status"`
	SessionID       *uuid.UUID `gorm:"type:uuid;index" json:"session_id,omitempty"`
	TriggerKind     string     `gorm:"size:32;index" json:"trigger_kind,omitempty"`
	LastPhase       string     `gorm:"size:64;index" json:"last_phase,omitempty"`
	LeaseOwner      string     `gorm:"size:255" json:"lease_owner,omitempty"`
	LeaseUntil      *time.Time `gorm:"index" json:"lease_until,omitempty"`
	Attempts        int        `gorm:"not null;default:0" json:"attempts"`
	LastError       string     `gorm:"type:text" json:"last_error,omitempty"`
	StartedAt       *time.Time `gorm:"index" json:"started_at,omitempty"`
	CompletedAt     *time.Time `gorm:"index" json:"completed_at,omitempty"`
	LastHeartbeatAt *time.Time `gorm:"index" json:"last_heartbeat_at,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

func (ProjectSpaceProfileJob) TableName() string {
	return "project_space_profile_jobs"
}

// ProjectSpaceBlob is the content-addressable storage (CAS) row for Space file
// payloads. Each unique sha256 is stored once and referenced from one or more
// ProjectSpaceRevision rows via BlobID (RefCount tracks references for GC).
//
// task 202605240923-space-storage-m1-foundations (T1):
//   - StorageClass = "inline" → bytes in InlineData (≤ 16 KB)
//   - StorageClass = "object" → ObjectKey points to MinIO; uses two-phase commit
//     (ObjectState pending → committed) so orphans can be garbage-collected.
type ProjectSpaceBlob struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	SHA256       string    `gorm:"size:64;not null;uniqueIndex:idx_project_space_blobs_sha256" json:"sha256"`
	SizeBytes    int64     `gorm:"not null;default:0" json:"size_bytes"`
	MimeType     string    `gorm:"size:128" json:"mime_type,omitempty"`
	StorageClass string    `gorm:"size:16;not null;default:'inline';index" json:"storage_class"`
	InlineData   []byte    `gorm:"type:bytea" json:"-"`
	ObjectKey    string    `gorm:"type:text" json:"object_key,omitempty"`
	// task 202605241104-FU bug fix: explicit column name. GORM's snake_case
	// converter splits ObjectETag → "object_e_tag" (it sees ETag as a word
	// boundary), but service code writes via map[string]any{"object_etag": …},
	// which silently failed. Force the column to match.
	ObjectETag string `gorm:"column:object_etag;size:128" json:"object_etag,omitempty"`
	// ObjectState lifecycle: pending (uploaded but not yet confirmed) → committed
	// (referenced by a revision) → orphaned (ref_count fell to 0, awaiting GC).
	ObjectState string         `gorm:"size:16;not null;default:'committed';index" json:"object_state"`
	RefCount    int            `gorm:"not null;default:0" json:"ref_count"`
	CreatedAt   time.Time      `json:"created_at"`
	CommittedAt *time.Time     `json:"committed_at,omitempty"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

func (ProjectSpaceBlob) TableName() string {
	return "project_space_blobs"
}
