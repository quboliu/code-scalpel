package artifact

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type Orchestrator struct {
	db       *gorm.DB
	notifier DispatchNotifier
}

func NewOrchestrator(db *gorm.DB, notifier DispatchNotifier) *Orchestrator {
	return &Orchestrator{db: db, notifier: notifier}
}

func (o *Orchestrator) Dispatch(ctx context.Context, projectID uuid.UUID, analysisVersion string) (DispatchResult, error) {
	if err := ensureDB(o.db); err != nil {
		return DispatchResult{}, err
	}
	if projectID == uuid.Nil {
		return DispatchResult{}, fmt.Errorf("project_id is required")
	}
	if analysisVersion == "" {
		return DispatchResult{}, fmt.Errorf("analysis_version is required")
	}

	result := DispatchResult{
		Runs:       make(map[models.ArtifactTrack]models.ArtifactRun, len(AllTracks)),
		Dispatched: make(map[models.ArtifactTrack]bool, len(AllTracks)),
	}

	err := o.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for _, track := range AllTracks {
			run, dispatched, err := o.dispatchTrack(ctx, tx, projectID, analysisVersion, track)
			if err != nil {
				return err
			}
			result.Runs[track] = run
			result.Dispatched[track] = dispatched
		}
		return nil
	})
	if err != nil {
		return DispatchResult{}, err
	}

	if o.notifier != nil {
		o.notifier.NotifyJobReady(ctx, WorkerLanguage)
	}
	return result, nil
}

func (o *Orchestrator) dispatchTrack(ctx context.Context, tx *gorm.DB, projectID uuid.UUID, analysisVersion string, track models.ArtifactTrack) (models.ArtifactRun, bool, error) {
	if _, err := jobTypeForTrack(track); err != nil {
		return models.ArtifactRun{}, false, err
	}

	seed := models.ArtifactRun{
		ID:              uuid.New(),
		ProjectID:       projectID,
		AnalysisVersion: analysisVersion,
		Track:           track,
		Status:          models.ArtifactRunStatusPending,
		ArtifactMeta:    "{}",
	}
	if err := tx.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "project_id"}, {Name: "analysis_version"}, {Name: "track"}},
		DoNothing: true,
	}).Create(&seed).Error; err != nil {
		return models.ArtifactRun{}, false, err
	}

	var run models.ArtifactRun
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("project_id = ? AND analysis_version = ? AND track = ?", projectID, analysisVersion, track).
		First(&run).Error; err != nil {
		return models.ArtifactRun{}, false, err
	}
	if run.JobID != nil {
		return run, false, nil
	}

	payload := JobPayload{
		ArtifactRunID:   run.ID,
		ProjectID:       projectID,
		AnalysisVersion: analysisVersion,
		Track:           track,
	}
	options, err := marshalJSON(payload)
	if err != nil {
		return models.ArtifactRun{}, false, err
	}
	jobType, err := jobTypeForTrack(track)
	if err != nil {
		return models.ArtifactRun{}, false, err
	}

	job := models.Job{
		ID:        uuid.New(),
		ProjectID: projectID,
		Status:    models.JobStatusPending,
		JobType:   jobType,
		Priority:  models.PriorityArtifact,
		Language:  WorkerLanguage,
		Options:   options,
	}
	if err := tx.Create(&job).Error; err != nil {
		return models.ArtifactRun{}, false, err
	}
	if err := tx.Model(&models.ArtifactRun{}).
		Where("id = ?", run.ID).
		Updates(map[string]any{"job_id": job.ID}).Error; err != nil {
		return models.ArtifactRun{}, false, err
	}

	run.JobID = &job.ID
	return run, true, nil
}
