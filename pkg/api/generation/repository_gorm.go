package generation

import (
	"context"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository creates a Repository backed by the given *gorm.DB.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

// CreateRun persists a new generation run row.
func (r *gormRepository) CreateRun(ctx context.Context, run *models.GenerationRun) error {
	return r.db.WithContext(ctx).Create(run).Error
}

// GetRunWithRelations loads a run by id with its DiagramSet,
// DiagramSetVersion and SourceJob associations preloaded.
func (r *gormRepository) GetRunWithRelations(ctx context.Context, runID uuid.UUID) (*models.GenerationRun, error) {
	var run models.GenerationRun
	if err := r.db.WithContext(ctx).
		Preload("DiagramSet").
		Preload("DiagramSetVersion").
		Preload("SourceJob").
		First(&run, "id = ?", runID).Error; err != nil {
		return nil, err
	}
	return &run, nil
}

// ListRunsByProject returns every run for projectID (same preloads as
// GetRunWithRelations), newest first.
func (r *gormRepository) ListRunsByProject(ctx context.Context, projectID uuid.UUID) ([]models.GenerationRun, error) {
	var runs []models.GenerationRun
	if err := r.db.WithContext(ctx).
		Preload("DiagramSet").
		Preload("DiagramSetVersion").
		Preload("SourceJob").
		Where("project_id = ?", projectID).
		Order("created_at DESC").
		Find(&runs).Error; err != nil {
		return nil, err
	}
	return runs, nil
}

// CancelRun transitions runID from pending/running to canceled, clearing the
// error message and stamping completed_at.
func (r *gormRepository) CancelRun(ctx context.Context, runID uuid.UUID, completedAt time.Time) (int64, error) {
	result := r.db.WithContext(ctx).Model(&models.GenerationRun{}).
		Where("id = ? AND status IN ?", runID, []string{"pending", "running"}).
		Updates(map[string]any{
			"status":        "canceled",
			"completed_at":  &completedAt,
			"error_message": "",
		})
	if result.Error != nil {
		return 0, result.Error
	}
	return result.RowsAffected, nil
}

// FindArtifactByID loads a generation artifact by id.
func (r *gormRepository) FindArtifactByID(ctx context.Context, artifactID uuid.UUID) (*models.GenerationArtifact, error) {
	var artifact models.GenerationArtifact
	if err := r.db.WithContext(ctx).First(&artifact, "id = ?", artifactID).Error; err != nil {
		return nil, err
	}
	return &artifact, nil
}

// FindProjectByID loads a project by id.
func (r *gormRepository) FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := r.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, err
	}
	return &project, nil
}

// FindDiagramSetByID loads a diagram set by id.
func (r *gormRepository) FindDiagramSetByID(ctx context.Context, diagramSetID uuid.UUID) (*models.DiagramSet, error) {
	var ds models.DiagramSet
	if err := r.db.WithContext(ctx).First(&ds, "id = ?", diagramSetID).Error; err != nil {
		return nil, err
	}
	return &ds, nil
}

// FindDiagramSetVersionByID loads a diagram set version by id.
func (r *gormRepository) FindDiagramSetVersionByID(ctx context.Context, versionID uuid.UUID) (*models.DiagramSetVersion, error) {
	var version models.DiagramSetVersion
	if err := r.db.WithContext(ctx).First(&version, "id = ?", versionID).Error; err != nil {
		return nil, err
	}
	return &version, nil
}

// CountDocumentsByIDs returns how many of the given document ids exist.
func (r *gormRepository) CountDocumentsByIDs(ctx context.Context, ids []uuid.UUID) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.Document{}).Where("id IN ?", ids).Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

// FindJobByIDAndProject loads a job scoped to a project.
func (r *gormRepository) FindJobByIDAndProject(ctx context.Context, jobID, projectID uuid.UUID) (*models.Job, error) {
	var job models.Job
	if err := r.db.WithContext(ctx).First(&job, "id = ? AND project_id = ?", jobID, projectID).Error; err != nil {
		return nil, err
	}
	return &job, nil
}

// FindLatestSuccessfulJobForProject returns the most recently completed
// successful job for projectID (completed_at DESC NULLS LAST, then created_at
// DESC).
func (r *gormRepository) FindLatestSuccessfulJobForProject(ctx context.Context, projectID uuid.UUID) (*models.Job, error) {
	var job models.Job
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND status = ?", projectID, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST, created_at DESC").
		First(&job).Error
	if err != nil {
		return nil, err
	}
	return &job, nil
}
