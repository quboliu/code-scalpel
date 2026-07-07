package graph

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository creates a Repository backed by the given *gorm.DB.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

// WithinTx runs fn against a Repository bound to a single database
// transaction.
func (r *gormRepository) WithinTx(ctx context.Context, fn func(tx Repository) error) error {
	return r.db.WithContext(ctx).Transaction(func(txDB *gorm.DB) error {
		return fn(&gormRepository{db: txDB})
	})
}

// ---------- Project ----------

func (r *gormRepository) GetProjectByID(ctx context.Context, projectID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := r.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return nil, err
	}
	return &project, nil
}

// ---------- Job ----------

func (r *gormRepository) CountInflightJobs(ctx context.Context, projectID uuid.UUID, jobType models.JobType, statuses []models.JobStatus) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).
		Model(&models.Job{}).
		Where("project_id = ? AND job_type = ? AND status IN ?", projectID, jobType, statuses).
		Count(&count).Error
	if err != nil {
		return 0, err
	}
	return count, nil
}

func (r *gormRepository) CreateJob(ctx context.Context, job *models.Job) error {
	return r.db.WithContext(ctx).Create(job).Error
}

func (r *gormRepository) NotifyJobReady(ctx context.Context, language string) {
	queue.New(r.db).NotifyJobReady(ctx, language)
}

func (r *gormRepository) FindLatestSuccessfulJob(ctx context.Context, projectID uuid.UUID) (*models.Job, error) {
	var job models.Job
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND status = ?", projectID, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST").
		Limit(1).
		First(&job).Error
	if err != nil {
		return nil, err
	}
	return &job, nil
}

func (r *gormRepository) FindLatestSuccessfulCodeAnalysisJob(ctx context.Context, projectID uuid.UUID) (*models.Job, error) {
	var job models.Job
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND job_type = ? AND status = ?",
			projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST").
		Limit(1).
		First(&job).Error
	if err != nil {
		return nil, err
	}
	return &job, nil
}

func (r *gormRepository) FindLatestSuccessfulCodeAnalysisJobTiebreak(ctx context.Context, projectID uuid.UUID) (*models.Job, error) {
	var job models.Job
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND job_type = ? AND status = ?",
			projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess).
		Order("completed_at DESC NULLS LAST, created_at DESC").
		Limit(1).
		First(&job).Error
	if err != nil {
		return nil, err
	}
	return &job, nil
}

func (r *gormRepository) ListRecentSuccessfulProjectIDs(ctx context.Context, limit int) ([]uuid.UUID, error) {
	if limit <= 0 {
		return nil, nil
	}
	type row struct {
		ProjectID uuid.UUID
	}
	rows := make([]row, 0, limit)
	err := r.db.WithContext(ctx).
		Model(&models.Job{}).
		Select("project_id").
		Where("status = ?", models.JobStatusSuccess).
		Group("project_id").
		Order("max(completed_at) DESC").
		Limit(limit).
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	result := make([]uuid.UUID, 0, len(rows))
	for _, row := range rows {
		result = append(result, row.ProjectID)
	}
	return result, nil
}

// ---------- GraphInsightSnapshot ----------

func (r *gormRepository) FindInsightSnapshot(ctx context.Context, projectID uuid.UUID, version string) (*models.GraphInsightSnapshot, error) {
	var snapshot models.GraphInsightSnapshot
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND version = ?", projectID, version).
		First(&snapshot).Error
	if err != nil {
		return nil, err
	}
	return &snapshot, nil
}

func (r *gormRepository) UpsertInsightSnapshot(ctx context.Context, projectID uuid.UUID, version string, snapshot *models.GraphInsightSnapshot) error {
	return r.db.WithContext(ctx).
		Where("project_id = ? AND version = ?", projectID, version).
		Assign(*snapshot).
		FirstOrCreate(snapshot).Error
}

// ---------- GraphMapEntityInsight ----------

func (r *gormRepository) FindMapEntityInsight(ctx context.Context, projectID uuid.UUID, kind, key, contextHash string) (*models.GraphMapEntityInsight, error) {
	var cached models.GraphMapEntityInsight
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND entity_kind = ? AND entity_key = ? AND context_hash = ?", projectID, kind, key, contextHash).
		First(&cached).Error
	if err != nil {
		return nil, err
	}
	return &cached, nil
}

func (r *gormRepository) UpsertMapEntityInsight(ctx context.Context, projectID uuid.UUID, kind, key, contextHash string, assign models.GraphMapEntityInsight, rec *models.GraphMapEntityInsight) error {
	return r.db.WithContext(ctx).
		Where("project_id = ? AND entity_kind = ? AND entity_key = ? AND context_hash = ?", projectID, kind, key, contextHash).
		Assign(assign).
		FirstOrCreate(rec).Error
}

// ---------- GraphBookmark ----------

func (r *gormRepository) ListBookmarksByProject(ctx context.Context, userID, projectID uuid.UUID) ([]models.GraphBookmark, error) {
	var items []models.GraphBookmark
	if err := r.db.WithContext(ctx).
		Where("user_id = ? AND project_id = ?", userID, projectID).
		Order("updated_at DESC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (r *gormRepository) FindBookmarkByNodeQName(ctx context.Context, userID, projectID uuid.UUID, nodeQName string) (*models.GraphBookmark, error) {
	var bm models.GraphBookmark
	err := r.db.WithContext(ctx).
		Where("user_id = ? AND project_id = ? AND node_qname = ?", userID, projectID, nodeQName).
		First(&bm).Error
	if err != nil {
		return nil, err
	}
	return &bm, nil
}

func (r *gormRepository) FindBookmarkByID(ctx context.Context, id, userID, projectID uuid.UUID) (*models.GraphBookmark, error) {
	var bm models.GraphBookmark
	if err := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ? AND project_id = ?", id, userID, projectID).
		First(&bm).Error; err != nil {
		return nil, err
	}
	return &bm, nil
}

func (r *gormRepository) InsertBookmark(ctx context.Context, bm *models.GraphBookmark) error {
	return r.db.WithContext(ctx).Create(bm).Error
}

func (r *gormRepository) SaveBookmark(ctx context.Context, bm *models.GraphBookmark) error {
	return r.db.WithContext(ctx).Save(bm).Error
}

func (r *gormRepository) DeleteBookmarkByID(ctx context.Context, id, userID, projectID uuid.UUID) (int64, error) {
	res := r.db.WithContext(ctx).
		Where("id = ? AND user_id = ? AND project_id = ?", id, userID, projectID).
		Delete(&models.GraphBookmark{})
	if res.Error != nil {
		return 0, res.Error
	}
	return res.RowsAffected, nil
}

// ---------- LexiconTerm ----------

func (r *gormRepository) FindLexiconTermsByVersion(ctx context.Context, projectID uuid.UUID, analysisVersion string, limit int) ([]models.LexiconTerm, error) {
	var terms []models.LexiconTerm
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND analysis_version = ?", projectID, analysisVersion).
		Order("entry_kind ASC, scope ASC, scope_ref ASC, term ASC").
		Limit(limit).
		Find(&terms).Error
	if err != nil {
		return nil, err
	}
	return terms, nil
}

func (r *gormRepository) FindLatestLexiconTerms(ctx context.Context, projectID uuid.UUID, limit int) ([]models.LexiconTerm, error) {
	var terms []models.LexiconTerm
	err := r.db.WithContext(ctx).
		Where("project_id = ?", projectID).
		Order("updated_at DESC, entry_kind ASC, scope ASC, scope_ref ASC, term ASC").
		Limit(limit).
		Find(&terms).Error
	if err != nil {
		return nil, err
	}
	return terms, nil
}

// ---------- ArtifactRun ----------

func (r *gormRepository) FindLatestSucceededArtifactRunByTrack(ctx context.Context, projectID uuid.UUID, track models.ArtifactTrack) (*models.ArtifactRun, error) {
	var run models.ArtifactRun
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND track = ? AND status = ?", projectID, track, models.ArtifactRunStatusSucceeded).
		Order("updated_at DESC").
		Limit(1).
		First(&run).Error
	if err != nil {
		return nil, err
	}
	return &run, nil
}

func (r *gormRepository) FindLatestSucceededArtifactRunWithSpaceItem(ctx context.Context, projectID uuid.UUID, track models.ArtifactTrack) (*models.ArtifactRun, error) {
	var run models.ArtifactRun
	err := r.db.WithContext(ctx).
		Where("project_id = ? AND track = ? AND status = ?", projectID, track, models.ArtifactRunStatusSucceeded).
		Where("space_item_id IS NOT NULL").
		Order("finished_at DESC NULLS LAST").
		Order("updated_at DESC").
		Order("created_at DESC").
		Limit(1).
		First(&run).Error
	if err != nil {
		return nil, err
	}
	return &run, nil
}

// ---------- Cards UA space documents ----------

func (r *gormRepository) FindProfileArtifactDocumentRow(ctx context.Context, projectID uuid.UUID) (cardsUaSpaceDocumentRow, error) {
	var row cardsUaSpaceDocumentRow
	err := r.db.WithContext(ctx).
		Table("artifact_runs AS ar").
		Select(spaceDocumentSelectList()).
		Joins("JOIN project_space_items AS psi ON psi.id = ar.space_item_id AND psi.project_id = ar.project_id AND psi.deleted_at IS NULL").
		Joins("JOIN project_space_revisions AS psr ON psr.id = psi.current_revision_id AND psr.project_id = ar.project_id AND psr.deleted_at IS NULL").
		Joins("LEFT JOIN project_space_blobs AS psb ON psb.id = psr.blob_id AND psb.deleted_at IS NULL").
		Where("ar.project_id = ? AND ar.track = ? AND ar.status = ?", projectID, models.ArtifactTrackProfile, models.ArtifactRunStatusSucceeded).
		Where("ar.space_item_id IS NOT NULL").
		Where("psi.visibility = ? AND psi.item_type = ? AND psi.file_kind = ?", models.SpaceVisibilityProject, models.SpaceItemTypeFile, models.SpaceFileKindMarkdown).
		Where("COALESCE(NULLIF(psr.content_text, ''), convert_from(psb.inline_data, 'UTF8'), '') <> ''").
		Order("ar.finished_at DESC NULLS LAST").
		Order("ar.updated_at DESC").
		Order("ar.created_at DESC").
		Limit(1).
		Scan(&row).Error
	if err != nil {
		return cardsUaSpaceDocumentRow{}, err
	}
	return row, nil
}

func (r *gormRepository) FindProfileCardSpaceDocumentRow(ctx context.Context, projectID uuid.UUID) (cardsUaSpaceDocumentRow, error) {
	var row cardsUaSpaceDocumentRow
	err := r.spaceDocumentQuery(ctx, projectID).
		Where("psi.profile_role = ?", models.SpaceProfileRoleProject).
		Order("CASE WHEN psi.locale = 'zh' THEN 0 WHEN psi.path = 'profile-card.md' THEN 1 ELSE 2 END").
		Order("psi.updated_at DESC").
		Limit(1).
		Scan(&row).Error
	if err != nil {
		return cardsUaSpaceDocumentRow{}, err
	}
	return row, nil
}

func (r *gormRepository) FindSpaceDocumentRows(ctx context.Context, projectID uuid.UUID, limit int, artifactVersionPrefix string, excludeArtifactsPrefix bool) ([]cardsUaSpaceDocumentRow, error) {
	query := r.spaceDocumentQuery(ctx, projectID).
		Where("(psi.profile_role IS NULL OR psi.profile_role <> ?)", models.SpaceProfileRoleProject).
		// 旧嵌套形状（artifacts/<job UUID>/<kind>/）与新平铺形状
		// （task 202607050629：artifacts/lexicon*.md 等，含 .v<N> 归档）双排除。
		Where("psi.path NOT LIKE ?", "artifacts/%/lexicon/%").
		Where("psi.path NOT LIKE ?", "artifacts/%/profile/%").
		Where("psi.path NOT LIKE ?", "artifacts/lexicon%").
		Where("psi.path NOT LIKE ?", "artifacts/symbols%").
		Where("psi.path NOT LIKE ?", "artifacts/project-profile%").
		Order("CASE WHEN lower(psi.path) LIKE '%readme%' THEN 0 WHEN psi.source_kind = 'generated' THEN 1 ELSE 2 END").
		Order("psi.updated_at DESC").
		Limit(limit)

	if artifactVersionPrefix != "" {
		query = query.Where("(psi.path NOT LIKE 'artifacts/%' OR psi.path LIKE ?)", "artifacts/"+artifactVersionPrefix+"/%")
	} else if excludeArtifactsPrefix {
		query = query.Where("psi.path NOT LIKE 'artifacts/%'")
	}

	var rows []cardsUaSpaceDocumentRow
	if err := query.Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// spaceDocumentQuery is the shared base query joining
// project_space_items/_revisions/_blobs for a project's markdown space
// documents. Chained further by FindProfileCardSpaceDocumentRow and
// FindSpaceDocumentRows, mirroring the pre-seam Service.spaceDocumentQuery
// helper exactly.
func (r *gormRepository) spaceDocumentQuery(ctx context.Context, projectID uuid.UUID) *gorm.DB {
	return r.db.WithContext(ctx).
		Table("project_space_items AS psi").
		Select(spaceDocumentSelectList()).
		Joins("JOIN project_space_revisions AS psr ON psr.id = psi.current_revision_id").
		Joins("LEFT JOIN project_space_blobs AS psb ON psb.id = psr.blob_id AND psb.deleted_at IS NULL").
		Where("psi.project_id = ? AND psi.deleted_at IS NULL AND psr.deleted_at IS NULL", projectID).
		Where("psi.visibility = ? AND psi.item_type = ? AND psi.file_kind = ?", models.SpaceVisibilityProject, models.SpaceItemTypeFile, models.SpaceFileKindMarkdown).
		Where("psi.current_revision_id IS NOT NULL").
		Where("COALESCE(NULLIF(psr.content_text, ''), convert_from(psb.inline_data, 'UTF8'), '') <> ''")
}

func spaceDocumentSelectList() string {
	return strings.Join([]string{
		"psi.id AS item_id",
		"psr.id AS revision_id",
		"psi.path AS path",
		"psi.name AS name",
		"psi.file_kind AS file_kind",
		"psi.source_kind AS source_kind",
		"psi.locale AS locale",
		"LEFT(COALESCE(NULLIF(psr.content_text, ''), convert_from(psb.inline_data, 'UTF8'), ''), 8192) AS content",
		"psr.size_bytes AS size_bytes",
		"psi.updated_at AS updated_at",
	}, ", ")
}
