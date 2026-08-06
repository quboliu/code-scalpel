package scripts

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
)

type ExecutionContext struct {
	OwnerID uuid.UUID
	EventID uint64
	Payload map[string]any
}

type ActionRunner interface {
	RerunArtifactTrack(ctx context.Context, ownerID uuid.UUID, params json.RawMessage) error
	RefreshLexicon(ctx context.Context, ownerID uuid.UUID, params json.RawMessage) error
	RunSkill(ctx context.Context, ownerID uuid.UUID, params json.RawMessage) error
	WriteMemory(ctx context.Context, ownerID uuid.UUID, params json.RawMessage) error
	Notify(ctx context.Context, ownerID uuid.UUID, params json.RawMessage) error
}

type Executor struct {
	runner ActionRunner
}

func NewExecutor(runner ActionRunner) *Executor {
	return &Executor{runner: runner}
}

func (e *Executor) Execute(ctx context.Context, execCtx ExecutionContext, recipe Recipe) error {
	if e == nil || e.runner == nil {
		return errors.New("script action runner is not configured")
	}
	for i, step := range recipe.Steps {
		var err error
		switch step.Action {
		case ActionRerunArtifactTrack:
			err = e.runner.RerunArtifactTrack(ctx, execCtx.OwnerID, step.Params)
		case ActionRefreshLexicon:
			err = e.runner.RefreshLexicon(ctx, execCtx.OwnerID, step.Params)
		case ActionRunSkill:
			err = e.runner.RunSkill(ctx, execCtx.OwnerID, step.Params)
		case ActionWriteMemory:
			err = e.runner.WriteMemory(ctx, execCtx.OwnerID, step.Params)
		case ActionNotify:
			err = e.runner.Notify(ctx, execCtx.OwnerID, step.Params)
		default:
			err = fmt.Errorf("unknown action %q", step.Action)
		}
		if err != nil {
			return fmt.Errorf("execute step %d (%s): %w", i, step.Action, err)
		}
	}
	return nil
}

type DefaultRunner struct {
	db     *gorm.DB
	memory *memorycore.Store
}

func NewDefaultRunner(db *gorm.DB, memory *memorycore.Store) *DefaultRunner {
	return &DefaultRunner{db: db, memory: memory}
}

func (r *DefaultRunner) RerunArtifactTrack(ctx context.Context, ownerID uuid.UUID, params json.RawMessage) error {
	var in struct {
		ProjectID       uuid.UUID `json:"project_id"`
		AnalysisVersion string    `json:"analysis_version"`
		Track           string    `json:"track"`
	}
	if err := decodeParams(params, &in); err != nil {
		return err
	}
	if in.ProjectID == uuid.Nil || in.AnalysisVersion == "" || in.Track == "" {
		return errors.New("project_id, analysis_version and track are required")
	}
	track := models.ArtifactTrack(in.Track)
	jobType, err := artifactJobType(track)
	if err != nil {
		return err
	}
	run := models.ArtifactRun{
		ID:              uuid.New(),
		ProjectID:       in.ProjectID,
		AnalysisVersion: in.AnalysisVersion,
		Track:           track,
		Status:          models.ArtifactRunStatusPending,
	}
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&run).Error; err != nil {
			return err
		}
		options, _ := json.Marshal(map[string]any{"artifact_run_id": run.ID})
		job := models.Job{
			ID:        uuid.New(),
			ProjectID: in.ProjectID,
			Status:    models.JobStatusPending,
			JobType:   jobType,
			Priority:  models.PriorityArtifact,
			Language:  "system",
			Options:   string(options),
		}
		if err := tx.Create(&job).Error; err != nil {
			return err
		}
		return tx.Model(&models.ArtifactRun{}).Where("id = ?", run.ID).Update("job_id", job.ID).Error
	})
}

func (r *DefaultRunner) RefreshLexicon(ctx context.Context, ownerID uuid.UUID, params json.RawMessage) error {
	var in struct {
		ProjectID       uuid.UUID `json:"project_id"`
		AnalysisVersion string    `json:"analysis_version"`
	}
	if err := decodeParams(params, &in); err != nil {
		return err
	}
	if in.AnalysisVersion == "" {
		in.AnalysisVersion = time.Now().UTC().Format(time.RFC3339Nano)
	}
	raw, _ := json.Marshal(map[string]any{
		"project_id":       in.ProjectID,
		"analysis_version": in.AnalysisVersion,
		"track":            string(models.ArtifactTrackLexicon),
	})
	return r.RerunArtifactTrack(ctx, ownerID, raw)
}

func (r *DefaultRunner) RunSkill(ctx context.Context, ownerID uuid.UUID, params json.RawMessage) error {
	return r.Notify(ctx, ownerID, json.RawMessage(fmt.Sprintf(`{"summary":"run_skill requested","details":%s}`, jsonOrObject(params))))
}

func (r *DefaultRunner) WriteMemory(ctx context.Context, ownerID uuid.UUID, params json.RawMessage) error {
	if r.memory == nil {
		return errors.New("memory store is not configured")
	}
	var in struct {
		Scope     memorycore.Scope  `json:"scope"`
		ProjectID *uuid.UUID        `json:"project_id"`
		Kind      memorycore.Kind   `json:"kind"`
		Title     string            `json:"title"`
		Content   string            `json:"content"`
		Source    memorycore.Source `json:"source"`
		Meta      map[string]any    `json:"meta"`
	}
	if err := decodeParams(params, &in); err != nil {
		return err
	}
	if in.Scope == "" {
		in.Scope = memorycore.ScopeUser
	}
	if in.Title == "" || in.Content == "" {
		return errors.New("title and content are required")
	}
	_, err := r.memory.Save(ctx, memorycore.Memory{
		Scope: in.Scope, OwnerID: ownerID, ProjectID: in.ProjectID,
		Kind: in.Kind, Title: in.Title, Content: in.Content, Source: in.Source, Meta: in.Meta,
	})
	return err
}

func (r *DefaultRunner) Notify(ctx context.Context, ownerID uuid.UUID, params json.RawMessage) error {
	var in struct {
		Summary string `json:"summary"`
		Details any    `json:"details"`
	}
	if err := decodeParams(params, &in); err != nil {
		return err
	}
	if in.Summary == "" {
		in.Summary = "hook notification"
	}
	now := time.Now().UTC()
	row := models.RoutineRun{
		ID:            uuid.New(),
		RoutineID:     uuid.Nil,
		UserID:        ownerID,
		Trigger:       models.RoutineTriggerManual,
		Status:        models.RoutineRunSuccess,
		StartedAt:     &now,
		CompletedAt:   &now,
		OutputSummary: in.Summary,
	}
	return r.db.WithContext(ctx).Create(&row).Error
}

func decodeParams(raw json.RawMessage, out any) error {
	if len(raw) == 0 {
		raw = json.RawMessage(`{}`)
	}
	if err := json.Unmarshal(raw, out); err != nil {
		return fmt.Errorf("parse params: %w", err)
	}
	return nil
}

func artifactJobType(track models.ArtifactTrack) (models.JobType, error) {
	switch track {
	case models.ArtifactTrackEnrich:
		return models.JobTypeArtifactEnrich, nil
	case models.ArtifactTrackLexicon:
		return models.JobTypeArtifactLexicon, nil
	case models.ArtifactTrackProfile:
		return models.JobTypeArtifactProfile, nil
	case models.ArtifactTrackDiagram:
		return models.JobTypeArtifactDiagram, nil
	default:
		return "", fmt.Errorf("unknown artifact track %q", track)
	}
}

func jsonOrObject(raw json.RawMessage) string {
	if len(raw) == 0 {
		return "{}"
	}
	return string(raw)
}
