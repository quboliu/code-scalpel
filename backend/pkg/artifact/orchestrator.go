package artifact

import (
	"context"
	"errors"
	"fmt"
	"time"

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
	lane, err := o.laneForAnalysisVersion(ctx, projectID, analysisVersion)
	if err != nil {
		return DispatchResult{}, err
	}
	return o.dispatchWithLane(ctx, projectID, analysisVersion, lane)
}

func (o *Orchestrator) DispatchWithLane(ctx context.Context, projectID uuid.UUID, analysisVersion string, lane models.JobQueueLane) (DispatchResult, error) {
	return o.dispatchWithLane(ctx, projectID, analysisVersion, normalizeJobQueueLane(lane))
}

func (o *Orchestrator) dispatchWithLane(ctx context.Context, projectID uuid.UUID, analysisVersion string, lane models.JobQueueLane) (DispatchResult, error) {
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
			run, dispatched, err := o.dispatchTrack(ctx, tx, projectID, analysisVersion, track, lane)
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

func (o *Orchestrator) DispatchTrack(ctx context.Context, projectID uuid.UUID, analysisVersion string, track models.ArtifactTrack) (models.ArtifactRun, bool, error) {
	lane, err := o.laneForAnalysisVersion(ctx, projectID, analysisVersion)
	if err != nil {
		return models.ArtifactRun{}, false, err
	}
	return o.dispatchTrackWithLane(ctx, projectID, analysisVersion, track, lane)
}

func (o *Orchestrator) DispatchTrackWithLane(ctx context.Context, projectID uuid.UUID, analysisVersion string, track models.ArtifactTrack, lane models.JobQueueLane) (models.ArtifactRun, bool, error) {
	return o.dispatchTrackWithLane(ctx, projectID, analysisVersion, track, normalizeJobQueueLane(lane))
}

func (o *Orchestrator) dispatchTrackWithLane(ctx context.Context, projectID uuid.UUID, analysisVersion string, track models.ArtifactTrack, lane models.JobQueueLane) (models.ArtifactRun, bool, error) {
	if err := ensureDB(o.db); err != nil {
		return models.ArtifactRun{}, false, err
	}
	if projectID == uuid.Nil {
		return models.ArtifactRun{}, false, fmt.Errorf("project_id is required")
	}
	if analysisVersion == "" {
		return models.ArtifactRun{}, false, fmt.Errorf("analysis_version is required")
	}
	var run models.ArtifactRun
	var dispatched bool
	err := o.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var err error
		run, dispatched, err = o.dispatchTrack(ctx, tx, projectID, analysisVersion, track, lane)
		return err
	})
	if err != nil {
		return models.ArtifactRun{}, false, err
	}
	if dispatched && o.notifier != nil {
		o.notifier.NotifyJobReady(ctx, WorkerLanguage)
	}
	return run, dispatched, nil
}

func (o *Orchestrator) RerunTrack(ctx context.Context, projectID uuid.UUID, analysisVersion string, track models.ArtifactTrack) (models.ArtifactRun, bool, error) {
	if err := ensureDB(o.db); err != nil {
		return models.ArtifactRun{}, false, err
	}
	if projectID == uuid.Nil {
		return models.ArtifactRun{}, false, fmt.Errorf("project_id is required")
	}
	if analysisVersion == "" {
		return models.ArtifactRun{}, false, fmt.Errorf("analysis_version is required")
	}
	if _, err := jobTypeForTrack(track); err != nil {
		return models.ArtifactRun{}, false, err
	}

	var run models.ArtifactRun
	err := o.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("project_id = ? AND analysis_version = ? AND track = ?", projectID, analysisVersion, track).
			First(&run).Error; err != nil {
			if err == gorm.ErrRecordNotFound {
				var dispatched bool
				var dispatchErr error
				run, dispatched, dispatchErr = o.dispatchTrack(ctx, tx, projectID, analysisVersion, track, models.JobQueueLaneInteractive)
				_ = dispatched
				return dispatchErr
			}
			return err
		}
		jobType, err := jobTypeForTrack(track)
		if err != nil {
			return err
		}
		payload := JobPayload{
			ArtifactRunID:   run.ID,
			ProjectID:       projectID,
			AnalysisVersion: analysisVersion,
			Track:           track,
		}
		options, err := marshalJSON(payload)
		if err != nil {
			return err
		}
		job := models.Job{
			ID:        uuid.New(),
			ProjectID: projectID,
			Status:    models.JobStatusPending,
			JobType:   jobType,
			Priority:  models.PriorityArtifact,
			QueueLane: models.JobQueueLaneInteractive,
			Language:  WorkerLanguage,
			Options:   options,
		}
		if err := tx.Create(&job).Error; err != nil {
			return err
		}
		now := time.Now().UTC()
		if err := tx.Model(&models.ArtifactRun{}).
			Where("id = ?", run.ID).
			Updates(map[string]any{
				"status":        models.ArtifactRunStatusPending,
				"job_id":        job.ID,
				"attempt":       0,
				"error_message": "",
				"started_at":    nil,
				"finished_at":   nil,
				"updated_at":    now,
			}).Error; err != nil {
			return err
		}
		run.JobID = &job.ID
		run.Status = models.ArtifactRunStatusPending
		return nil
	})
	if err != nil {
		return models.ArtifactRun{}, false, err
	}
	if o.notifier != nil {
		o.notifier.NotifyJobReady(ctx, WorkerLanguage)
	}
	return run, true, nil
}

func (o *Orchestrator) dispatchTrack(ctx context.Context, tx *gorm.DB, projectID uuid.UUID, analysisVersion string, track models.ArtifactTrack, lane models.JobQueueLane) (models.ArtifactRun, bool, error) {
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
		QueueLane: normalizeJobQueueLane(lane),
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

func (o *Orchestrator) laneForAnalysisVersion(ctx context.Context, projectID uuid.UUID, analysisVersion string) (models.JobQueueLane, error) {
	sourceJobID, err := uuid.Parse(analysisVersion)
	if err != nil {
		return models.JobQueueLaneInteractive, nil
	}
	var sourceJob models.Job
	err = o.db.WithContext(ctx).
		Select("queue_lane").
		Where("id = ? AND project_id = ?", sourceJobID, projectID).
		First(&sourceJob).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return models.JobQueueLaneInteractive, nil
	}
	if err != nil {
		return "", fmt.Errorf("load source job lane: %w", err)
	}
	return normalizeJobQueueLane(sourceJob.QueueLane), nil
}

func normalizeJobQueueLane(lane models.JobQueueLane) models.JobQueueLane {
	switch lane {
	case models.JobQueueLaneBatch:
		return models.JobQueueLaneBatch
	default:
		return models.JobQueueLaneInteractive
	}
}
