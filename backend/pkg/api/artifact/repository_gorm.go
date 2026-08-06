package artifact

import (
	"context"
	"errors"
	"strings"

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

func (r *gormRepository) FindProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := r.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, err
	}
	return &project, nil
}

func (r *gormRepository) FindArtifactWithRelations(ctx context.Context, artifactID uuid.UUID) (*models.GenerationArtifact, error) {
	var artifact models.GenerationArtifact
	if err := r.db.WithContext(ctx).
		Preload("GenerationRun").
		Preload("GenerationRun.DiagramSet").
		Preload("GenerationRun.DiagramSetVersion").
		First(&artifact, "id = ?", artifactID).Error; err != nil {
		return nil, err
	}
	return &artifact, nil
}

func (r *gormRepository) ListArtifactsByProject(ctx context.Context, projectID uuid.UUID, filter ListArtifactsFilter) ([]models.GenerationArtifact, int64, error) {
	query := r.db.WithContext(ctx).Model(&models.GenerationArtifact{}).
		Where("project_id = ?", projectID)

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var artifacts []models.GenerationArtifact
	offset := (filter.Page - 1) * filter.PageSize
	if err := query.
		Preload("GenerationRun").
		Preload("GenerationRun.DiagramSet").
		Preload("GenerationRun.DiagramSetVersion").
		Order("created_at DESC").
		Offset(offset).
		Limit(filter.PageSize).
		Find(&artifacts).Error; err != nil {
		return nil, 0, err
	}

	return artifacts, total, nil
}

func (r *gormRepository) FindArtifactLineageIDs(ctx context.Context, artifactID uuid.UUID) ([]uuid.UUID, error) {
	type lineageIDRow struct {
		ID uuid.UUID `gorm:"column:id"`
	}

	const lineageQuery = `
WITH RECURSIVE ancestors AS (
    SELECT id, parent_artifact_id, version_no, created_at
    FROM generation_artifacts
    WHERE id = ?
    UNION ALL
    SELECT parent.id, parent.parent_artifact_id, parent.version_no, parent.created_at
    FROM generation_artifacts AS parent
    JOIN ancestors ON ancestors.parent_artifact_id = parent.id
),
root AS (
    SELECT id
    FROM ancestors
    WHERE parent_artifact_id IS NULL
    ORDER BY version_no ASC, created_at ASC
    LIMIT 1
),
lineage AS (
    SELECT ga.id, ga.parent_artifact_id, ga.version_no, ga.created_at
    FROM generation_artifacts AS ga
    JOIN root ON ga.id = root.id
    UNION ALL
    SELECT child.id, child.parent_artifact_id, child.version_no, child.created_at
    FROM generation_artifacts AS child
    JOIN lineage ON child.parent_artifact_id = lineage.id
)
SELECT id
FROM lineage
ORDER BY version_no ASC, created_at ASC
`

	var rows []lineageIDRow
	if err := r.db.WithContext(ctx).Raw(lineageQuery, artifactID).Scan(&rows).Error; err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, 0, len(rows))
	for i := range rows {
		ids = append(ids, rows[i].ID)
	}
	return ids, nil
}

func (r *gormRepository) ListArtifactsByIDsWithRelations(ctx context.Context, ids []uuid.UUID) ([]models.GenerationArtifact, error) {
	var artifacts []models.GenerationArtifact
	if err := r.db.WithContext(ctx).
		Preload("GenerationRun").
		Preload("GenerationRun.DiagramSet").
		Preload("GenerationRun.DiagramSetVersion").
		Preload("GenerationRun.SourceJob").
		Where("id IN ?", ids).
		Find(&artifacts).Error; err != nil {
		return nil, err
	}
	return artifacts, nil
}

func (r *gormRepository) ListArtifactFeedback(ctx context.Context, artifactID uuid.UUID) ([]models.GenerationFeedback, int64, error) {
	query := r.db.WithContext(ctx).Model(&models.GenerationFeedback{}).Where("artifact_id = ?", artifactID)
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var feedback []models.GenerationFeedback
	if err := query.
		Preload("User").
		Order("created_at DESC").
		Find(&feedback).Error; err != nil {
		return nil, 0, err
	}
	return feedback, total, nil
}

func (r *gormRepository) CreateArtifactFeedback(ctx context.Context, feedback *models.GenerationFeedback) error {
	return r.db.WithContext(ctx).Create(feedback).Error
}

func (r *gormRepository) FindArtifactFeedbackWithUser(ctx context.Context, feedbackID uuid.UUID) (*models.GenerationFeedback, error) {
	var feedback models.GenerationFeedback
	if err := r.db.WithContext(ctx).Preload("User").First(&feedback, "id = ?", feedbackID).Error; err != nil {
		return nil, err
	}
	return &feedback, nil
}

func (r *gormRepository) FindGenerationRunWithRelations(ctx context.Context, runID uuid.UUID) (*models.GenerationRun, error) {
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

func (r *gormRepository) ListGenerationContextItems(ctx context.Context, generationRunID uuid.UUID) ([]models.GenerationContextItem, error) {
	var items []models.GenerationContextItem
	if err := r.db.WithContext(ctx).
		Where("generation_run_id = ?", generationRunID).
		Order("order_no ASC, created_at ASC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *gormRepository) ListLexiconTerms(ctx context.Context, projectID uuid.UUID, filter ListLexiconFilter) ([]models.LexiconTerm, int64, error) {
	query := r.db.WithContext(ctx).Model(&models.LexiconTerm{}).Where("project_id = ?", projectID)
	if strings.TrimSpace(filter.AnalysisVersion) != "" {
		query = query.Where("analysis_version = ?", strings.TrimSpace(filter.AnalysisVersion))
	}
	if kind := normalizeLexiconEntryKind(filter.EntryKind); kind != "" {
		query = query.Where("entry_kind = ?", kind)
	}
	if strings.TrimSpace(filter.Scope) != "" {
		query = query.Where("scope = ?", strings.TrimSpace(filter.Scope))
	}
	if strings.TrimSpace(filter.ScopeRef) != "" {
		query = query.Where("scope_ref = ?", strings.TrimSpace(filter.ScopeRef))
	}
	if strings.TrimSpace(filter.Domain) != "" {
		query = query.Where("domain = ?", strings.TrimSpace(filter.Domain))
	}
	if q := strings.TrimSpace(filter.Query); q != "" {
		like := "%" + strings.ToLower(q) + "%"
		query = query.Where("LOWER(term) LIKE ? OR LOWER(category) LIKE ? OR LOWER(definition) LIKE ? OR LOWER(usage) LIKE ? OR LOWER(aliases) LIKE ?", like, like, like, like, like)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var terms []models.LexiconTerm
	if err := query.Order("scope ASC, scope_ref ASC, term ASC").
		Offset((filter.Page - 1) * filter.PageSize).
		Limit(filter.PageSize).
		Find(&terms).Error; err != nil {
		return nil, 0, err
	}

	return terms, total, nil
}

func (r *gormRepository) LexiconFacets(ctx context.Context, projectID uuid.UUID, analysisVersion, entryKind string) ([]string, []string, error) {
	query := r.db.WithContext(ctx).Model(&models.LexiconTerm{}).Where("project_id = ?", projectID)
	if strings.TrimSpace(analysisVersion) != "" {
		query = query.Where("analysis_version = ?", strings.TrimSpace(analysisVersion))
	}
	if kind := normalizeLexiconEntryKind(entryKind); kind != "" {
		query = query.Where("entry_kind = ?", kind)
	}
	var scopes []string
	if err := query.Distinct("scope").Where("scope <> ''").Order("scope ASC").Pluck("scope", &scopes).Error; err != nil {
		return nil, nil, err
	}
	query = r.db.WithContext(ctx).Model(&models.LexiconTerm{}).Where("project_id = ?", projectID)
	if strings.TrimSpace(analysisVersion) != "" {
		query = query.Where("analysis_version = ?", strings.TrimSpace(analysisVersion))
	}
	if kind := normalizeLexiconEntryKind(entryKind); kind != "" {
		query = query.Where("entry_kind = ?", kind)
	}
	var domains []string
	if err := query.Distinct("domain").Where("domain <> ''").Order("domain ASC").Pluck("domain", &domains).Error; err != nil {
		return nil, nil, err
	}
	return scopes, domains, nil
}

func (r *gormRepository) FindLatestSucceededLexiconRun(ctx context.Context, projectID uuid.UUID, analysisVersion string) (*models.ArtifactRun, error) {
	query := r.db.WithContext(ctx).Model(&models.ArtifactRun{}).
		Where("project_id = ? AND track = ?", projectID, models.ArtifactTrackLexicon).
		Where("status = ?", models.ArtifactRunStatusSucceeded)
	if strings.TrimSpace(analysisVersion) != "" {
		query = query.Where("analysis_version = ?", strings.TrimSpace(analysisVersion))
	}
	var run models.ArtifactRun
	if err := query.Order("finished_at DESC, updated_at DESC").First(&run).Error; err != nil {
		return nil, err
	}
	return &run, nil
}

func (r *gormRepository) FindLatestArtifactRunAnalysisVersion(ctx context.Context, projectID uuid.UUID) (string, error) {
	var latest string
	if err := r.db.WithContext(ctx).Model(&models.ArtifactRun{}).
		Where("project_id = ?", projectID).
		Order("created_at DESC").
		Limit(1).
		Pluck("analysis_version", &latest).Error; err != nil {
		return "", err
	}
	return latest, nil
}

func (r *gormRepository) ListArtifactRunsByProjectAndVersion(ctx context.Context, projectID uuid.UUID, analysisVersion string) ([]models.ArtifactRun, error) {
	query := r.db.WithContext(ctx).Model(&models.ArtifactRun{}).Where("project_id = ?", projectID)
	if strings.TrimSpace(analysisVersion) != "" {
		query = query.Where("analysis_version = ?", strings.TrimSpace(analysisVersion))
	}
	var runs []models.ArtifactRun
	if err := query.Order("track ASC").Find(&runs).Error; err != nil {
		return nil, err
	}
	return runs, nil
}

func (r *gormRepository) ListArtifactRunsByProject(ctx context.Context, projectID uuid.UUID) ([]models.ArtifactRun, error) {
	var runs []models.ArtifactRun
	if err := r.db.WithContext(ctx).
		Where("project_id = ?", projectID).
		Order("created_at DESC, updated_at DESC").
		Find(&runs).Error; err != nil {
		return nil, err
	}
	return runs, nil
}

func (r *gormRepository) FindLatestCodeAnalysisJob(ctx context.Context, projectID uuid.UUID) (*models.Job, error) {
	var job models.Job
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND job_type = ?", projectID, models.JobTypeCodeAnalysis).
		Order("created_at DESC, updated_at DESC").
		Limit(1).
		First(&job).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &job, nil
}

func (r *gormRepository) FindAnalysisRunByJobID(ctx context.Context, jobID uuid.UUID) (*models.AnalysisRun, error) {
	var run models.AnalysisRun
	err := r.db.WithContext(ctx).Where("job_id = ?", jobID).First(&run).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &run, nil
}

func (r *gormRepository) CountInflightLayoutRebuildJobs(ctx context.Context, projectID uuid.UUID) (int64, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&models.Job{}).
		Where("project_id = ? AND job_type = ? AND status IN ?",
			projectID, models.JobTypeLayoutRebuild,
			[]models.JobStatus{models.JobStatusPending, models.JobStatusProcessing}).
		Count(&count).Error; err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) FindLatestSuccessfulAnalysisJob(ctx context.Context, projectID uuid.UUID) (*models.Job, error) {
	var job models.Job
	if err := r.db.WithContext(ctx).
		Where("project_id = ? AND status = ? AND job_type = ?", projectID, models.JobStatusSuccess, models.JobTypeCodeAnalysis).
		Order("completed_at DESC, created_at DESC").
		Limit(1).
		First(&job).Error; err != nil {
		return nil, err
	}
	return &job, nil
}

func (r *gormRepository) FindArtifactRunByProjectVersionTrack(ctx context.Context, projectID uuid.UUID, analysisVersion string, track models.ArtifactTrack) (*models.ArtifactRun, error) {
	var run models.ArtifactRun
	if err := r.db.WithContext(ctx).
		Where("project_id = ? AND analysis_version = ? AND track = ?", projectID, analysisVersion, track).
		First(&run).Error; err != nil {
		return nil, err
	}
	return &run, nil
}
