package models

import (
	"time"

	"github.com/google/uuid"
)

type ArtifactTrack string

const (
	ArtifactTrackEnrich  ArtifactTrack = "enrich"
	ArtifactTrackLexicon ArtifactTrack = "lexicon"
	// ArtifactTrackProfile 是「项目画像」轨（原 readme 轨更名，task 202606121148）。
	// 与 Profile Card 合一为单一管线；命名与作者自带 README 区分，强调基于源码
	// 事实的解剖报告。DB 历史值 'readme' 由 MigrateArtifactReadmeToProfile 迁移。
	ArtifactTrackProfile ArtifactTrack = "profile"
	ArtifactTrackDiagram ArtifactTrack = "diagram"
)

type ArtifactRunStatus string

const (
	ArtifactRunStatusPending   ArtifactRunStatus = "pending"
	ArtifactRunStatusRunning   ArtifactRunStatus = "running"
	ArtifactRunStatusSucceeded ArtifactRunStatus = "succeeded"
	ArtifactRunStatusFailed    ArtifactRunStatus = "failed"
	ArtifactRunStatusSkipped   ArtifactRunStatus = "skipped"
)

type ArtifactRun struct {
	ID               uuid.UUID         `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID        uuid.UUID         `gorm:"type:uuid;not null;index;uniqueIndex:uq_artifact_runs_identity,priority:1" json:"project_id"`
	Project          Project           `gorm:"foreignKey:ProjectID" json:"-"`
	AnalysisVersion  string            `gorm:"size:128;not null;uniqueIndex:uq_artifact_runs_identity,priority:2;index" json:"analysis_version"`
	Track            ArtifactTrack     `gorm:"size:32;not null;uniqueIndex:uq_artifact_runs_identity,priority:3;index" json:"track"`
	Status           ArtifactRunStatus `gorm:"size:20;not null;default:'pending';index" json:"status"`
	JobID            *uuid.UUID        `gorm:"type:uuid;index" json:"job_id,omitempty"`
	Job              *Job              `gorm:"foreignKey:JobID" json:"-"`
	Attempt          int               `gorm:"not null;default:0" json:"attempt"`
	ErrorMessage     string            `gorm:"type:text" json:"error_message,omitempty"`
	SpaceItemID      *uuid.UUID        `gorm:"type:uuid;index" json:"space_item_id,omitempty"`
	LexiconTermCount int               `gorm:"not null;default:0" json:"lexicon_term_count"`
	ArtifactMeta     string            `gorm:"type:jsonb;not null;default:'{}'" json:"artifact_meta"`
	StartedAt        *time.Time        `json:"started_at,omitempty"`
	FinishedAt       *time.Time        `json:"finished_at,omitempty"`
	CreatedAt        time.Time         `json:"created_at"`
	UpdatedAt        time.Time         `json:"updated_at"`
}

func (ArtifactRun) TableName() string {
	return "artifact_runs"
}
