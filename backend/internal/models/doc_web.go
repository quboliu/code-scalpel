package models

import (
	"time"

	"github.com/google/uuid"
)

const (
	DocWebSearchStatusRunning   = "running"
	DocWebSearchStatusCompleted = "completed"
	DocWebSearchStatusFailed    = "failed"

	DocWebSnapshotStatusFetched = "fetched"
	DocWebSnapshotStatusFailed  = "failed"
)

type DocWebSearchRun struct {
	ID             uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID         uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
	PlanID         uuid.UUID  `gorm:"type:uuid;not null;index" json:"plan_id"`
	DLPScanRunID   *uuid.UUID `gorm:"type:uuid;index" json:"dlp_scan_run_id,omitempty"`
	Provider       string     `gorm:"size:80;not null;index" json:"provider"`
	Query          string     `gorm:"type:text;not null" json:"query"`
	RedactedQuery  string     `gorm:"type:text;not null" json:"redacted_query"`
	Status         string     `gorm:"size:32;not null;default:'running';index" json:"status"`
	ResultsCount   int        `gorm:"not null;default:0" json:"results_count"`
	SnapshotsCount int        `gorm:"not null;default:0" json:"snapshots_count"`
	ErrorMessage   string     `gorm:"type:text" json:"error_message,omitempty"`
	MetadataJSON   string     `gorm:"type:jsonb;not null;default:'{}'" json:"metadata_json"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

func (DocWebSearchRun) TableName() string { return "doc_web_search_runs" }

type DocWebSnapshot struct {
	ID            uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
	PlanID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"plan_id"`
	SearchRunID   *uuid.UUID `gorm:"type:uuid;index" json:"search_run_id,omitempty"`
	URL           string     `gorm:"type:text;not null" json:"url"`
	FinalURL      string     `gorm:"type:text" json:"final_url,omitempty"`
	Title         string     `gorm:"type:text" json:"title,omitempty"`
	Snippet       string     `gorm:"type:text" json:"snippet,omitempty"`
	Status        string     `gorm:"size:32;not null;index" json:"status"`
	HTTPStatus    int        `gorm:"not null;default:0" json:"http_status"`
	ContentType   string     `gorm:"size:160" json:"content_type,omitempty"`
	ContentSHA256 string     `gorm:"size:128;index" json:"content_sha256,omitempty"`
	Excerpt       string     `gorm:"type:text" json:"excerpt,omitempty"`
	SnapshotText  string     `gorm:"type:text" json:"snapshot_text,omitempty"`
	ErrorMessage  string     `gorm:"type:text" json:"error_message,omitempty"`
	FetchedAt     *time.Time `json:"fetched_at,omitempty"`
	MetadataJSON  string     `gorm:"type:jsonb;not null;default:'{}'" json:"metadata_json"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

func (DocWebSnapshot) TableName() string { return "doc_web_snapshots" }
