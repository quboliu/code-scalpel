package models

import (
	"time"

	"github.com/google/uuid"
)

// ParadigmExtractionJobStatus 表示一次范式自动抽取任务的生命周期状态。
type ParadigmExtractionJobStatus string

const (
	ParadigmExtractionJobPending           ParadigmExtractionJobStatus = "pending"
	ParadigmExtractionJobProcessing        ParadigmExtractionJobStatus = "processing"
	ParadigmExtractionJobSuccess           ParadigmExtractionJobStatus = "success"
	ParadigmExtractionJobFailed            ParadigmExtractionJobStatus = "failed"
	ParadigmExtractionJobSkippedUserEdited ParadigmExtractionJobStatus = "skipped_user_edited"
)

// Valid 报告状态是否属于抽取任务已公布的状态集。
func (s ParadigmExtractionJobStatus) Valid() bool {
	switch s {
	case ParadigmExtractionJobPending,
		ParadigmExtractionJobProcessing,
		ParadigmExtractionJobSuccess,
		ParadigmExtractionJobFailed,
		ParadigmExtractionJobSkippedUserEdited:
		return true
	default:
		return false
	}
}

// Active 报告任务是否正占用资产的唯一 active 槽位。
func (s ParadigmExtractionJobStatus) Active() bool {
	return s == ParadigmExtractionJobPending || s == ParadigmExtractionJobProcessing
}

// ParadigmExtractionJob 是 document / diagram 范式自动抽取的独立任务行。
//
// 它不复用代码分析 jobs 表，因为后者强制要求 project_id，而文档和图集
// 均不以 project 作为任务上下文。active 去重由 bootstrap 局部唯一索引保证。
type ParadigmExtractionJob struct {
	ID        uuid.UUID                   `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	AssetKind ParadigmAssetKind           `gorm:"type:varchar(16);not null;index:idx_paradigm_extraction_jobs_asset_created,priority:1" json:"asset_kind"`
	AssetID   uuid.UUID                   `gorm:"type:uuid;not null;index:idx_paradigm_extraction_jobs_asset_created,priority:2" json:"asset_id"`
	Status    ParadigmExtractionJobStatus `gorm:"type:varchar(24);not null;default:'pending';index:idx_paradigm_extraction_jobs_status_created,priority:1;index:idx_paradigm_extraction_jobs_status_updated,priority:1" json:"status"`
	Error     string                      `gorm:"type:text" json:"error,omitempty"`
	Attempts  int                         `gorm:"not null;default:0" json:"attempts"`
	CreatedAt time.Time                   `gorm:"index:idx_paradigm_extraction_jobs_asset_created,priority:3,sort:desc;index:idx_paradigm_extraction_jobs_status_created,priority:2" json:"created_at"`
	UpdatedAt time.Time                   `gorm:"index:idx_paradigm_extraction_jobs_status_updated,priority:2" json:"updated_at"`
}

func (ParadigmExtractionJob) TableName() string { return "paradigm_extraction_jobs" }
