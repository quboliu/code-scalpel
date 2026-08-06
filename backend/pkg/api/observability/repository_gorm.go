package observability

import (
	"context"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// gormRepository is the GORM-backed implementation of Repository.
type gormRepository struct {
	db *gorm.DB
}

// NewGormRepository creates a Repository backed by the given *gorm.DB.
func NewGormRepository(db *gorm.DB) Repository {
	return &gormRepository{db: db}
}

// Ping checks the underlying SQL connection is reachable.
func (r *gormRepository) Ping(ctx context.Context) error {
	sqlDB, err := r.db.DB()
	if err != nil {
		return err
	}
	return sqlDB.PingContext(ctx)
}

// CountVisibleProjects counts distinct projects visible to userID.
func (r *gormRepository) CountVisibleProjects(ctx context.Context, userID uuid.UUID) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).
		Model(&models.Project{}).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Distinct("id").
		Count(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

// ListVisibleJobs returns every job visible to userID.
func (r *gormRepository) ListVisibleJobs(ctx context.Context, userID uuid.UUID) ([]models.Job, error) {
	var jobs []models.Job
	if err := r.db.WithContext(ctx).
		Model(&models.Job{}).
		Joins("JOIN projects ON projects.id = jobs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Preload("Project").
		Order("jobs.created_at DESC").
		Find(&jobs).Error; err != nil {
		return nil, err
	}
	return jobs, nil
}

// ListVisibleGenerationRuns returns every generation run visible to userID.
func (r *gormRepository) ListVisibleGenerationRuns(ctx context.Context, userID uuid.UUID) ([]models.GenerationRun, error) {
	var runs []models.GenerationRun
	if err := r.db.WithContext(ctx).
		Model(&models.GenerationRun{}).
		Joins("JOIN projects ON projects.id = generation_runs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Preload("Project").
		Preload("DiagramSet").
		Order("generation_runs.created_at DESC").
		Find(&runs).Error; err != nil {
		return nil, err
	}
	return runs, nil
}

// CountVisibleArtifacts counts generation artifacts visible to userID.
func (r *gormRepository) CountVisibleArtifacts(ctx context.Context, userID uuid.UUID) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).
		Model(&models.GenerationArtifact{}).
		Joins("JOIN projects ON projects.id = generation_artifacts.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Count(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

// CountArtifactsByRunIDs returns artifact counts keyed by generation run id.
func (r *gormRepository) CountArtifactsByRunIDs(ctx context.Context, runIDs []uuid.UUID) (map[uuid.UUID]int64, error) {
	counts := make(map[uuid.UUID]int64, len(runIDs))
	if len(runIDs) == 0 {
		return counts, nil
	}

	var rows []struct {
		GenerationRunID uuid.UUID `gorm:"column:generation_run_id"`
		Count           int64     `gorm:"column:count"`
	}
	if err := r.db.WithContext(ctx).
		Model(&models.GenerationArtifact{}).
		Select("generation_run_id, COUNT(*) AS count").
		Where("generation_run_id IN ?", runIDs).
		Group("generation_run_id").
		Scan(&rows).Error; err != nil {
		return nil, err
	}

	for _, row := range rows {
		counts[row.GenerationRunID] = row.Count
	}
	return counts, nil
}

// CountProfileCardJobsByStatus returns visible profile-card jobs grouped by status.
func (r *gormRepository) CountProfileCardJobsByStatus(ctx context.Context, userID uuid.UUID) ([]ProfileCardStatusCount, error) {
	var rows []ProfileCardStatusCount
	if err := r.db.WithContext(ctx).
		Model(&models.ProjectSpaceProfileJob{}).
		Joins("JOIN projects ON projects.id = project_space_profile_jobs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Select("project_space_profile_jobs.status, COUNT(*) as count").
		Group("project_space_profile_jobs.status").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// CountProfileCardJobsByTrigger returns visible profile-card jobs grouped by trigger kind.
func (r *gormRepository) CountProfileCardJobsByTrigger(ctx context.Context, userID uuid.UUID) ([]ProfileCardTriggerCount, error) {
	var rows []ProfileCardTriggerCount
	if err := r.db.WithContext(ctx).
		Model(&models.ProjectSpaceProfileJob{}).
		Joins("JOIN projects ON projects.id = project_space_profile_jobs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Select("project_space_profile_jobs.trigger_kind, COUNT(*) as count").
		Group("project_space_profile_jobs.trigger_kind").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// CountStaleProfileCardJobs counts stale visible profile-card jobs.
func (r *gormRepository) CountStaleProfileCardJobs(ctx context.Context, userID uuid.UUID, cutoff time.Time) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).
		Model(&models.ProjectSpaceProfileJob{}).
		Joins("JOIN projects ON projects.id = project_space_profile_jobs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Where("project_space_profile_jobs.status IN ?", []string{models.SpaceProfileJobPending, models.SpaceProfileJobProcessing}).
		Where("COALESCE(project_space_profile_jobs.last_heartbeat_at, project_space_profile_jobs.started_at, project_space_profile_jobs.updated_at) < ?", cutoff).
		Count(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

// ListProfileCardJobs returns filtered visible profile-card jobs.
func (r *gormRepository) ListProfileCardJobs(ctx context.Context, userID uuid.UUID, limit, offset int, status string, staleOnly, activeOnly bool, cutoff time.Time) ([]models.ProjectSpaceProfileJob, error) {
	query := r.db.WithContext(ctx).
		Model(&models.ProjectSpaceProfileJob{}).
		Joins("JOIN projects ON projects.id = project_space_profile_jobs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Preload("Project")
	if status != "" {
		query = query.Where("project_space_profile_jobs.status = ?", status)
	}
	if activeOnly {
		query = query.Where("project_space_profile_jobs.status IN ?", []string{models.SpaceProfileJobPending, models.SpaceProfileJobProcessing})
	}
	if staleOnly {
		query = query.
			Where("project_space_profile_jobs.status IN ?", []string{models.SpaceProfileJobPending, models.SpaceProfileJobProcessing}).
			Where("COALESCE(last_heartbeat_at, project_space_profile_jobs.updated_at, started_at, project_space_profile_jobs.created_at) < ?", cutoff)
	}

	var jobs []models.ProjectSpaceProfileJob
	if err := query.Order("project_space_profile_jobs.created_at DESC").
		Limit(limit).
		Offset(offset).
		Find(&jobs).Error; err != nil {
		return nil, err
	}
	return jobs, nil
}

// CountAgentSessions counts visible agent sessions.
func (r *gormRepository) CountAgentSessions(ctx context.Context, userID uuid.UUID) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).Model(&models.AgentSession{}).
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Count(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

// CountAgentSessionsByStatus counts visible agent sessions with status.
func (r *gormRepository) CountAgentSessionsByStatus(ctx context.Context, userID uuid.UUID, status string) (int64, error) {
	var total int64
	if err := r.db.WithContext(ctx).Model(&models.AgentSession{}).
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Where("agent_sessions.status = ?", status).
		Count(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

// SumAgentSessionTokens sums visible agent session tokens.
func (r *gormRepository) SumAgentSessionTokens(ctx context.Context, userID uuid.UUID) (int64, error) {
	var totalTokens int64
	if err := r.db.WithContext(ctx).Model(&models.AgentSession{}).
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Select("COALESCE(SUM(total_prompt_tokens + total_completion_tokens), 0)").
		Scan(&totalTokens).Error; err != nil {
		return 0, err
	}
	return totalTokens, nil
}

// ListAgentSessions returns visible agent sessions.
func (r *gormRepository) ListAgentSessions(ctx context.Context, userID uuid.UUID) ([]models.AgentSession, error) {
	var sessions []models.AgentSession
	if err := r.db.WithContext(ctx).Model(&models.AgentSession{}).
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Preload("Project").
		Order("agent_sessions.created_at DESC").
		Find(&sessions).Error; err != nil {
		return nil, err
	}
	return sessions, nil
}

// AgentToolCallStats aggregates visible agent tool calls.
func (r *gormRepository) AgentToolCallStats(ctx context.Context, userID uuid.UUID) ([]ToolCallStatRow, error) {
	var rows []ToolCallStatRow
	if err := r.db.WithContext(ctx).
		Model(&models.AgentStep{}).
		Select(`agent_steps.tool_name,
			COUNT(*) as call_count,
			AVG(agent_steps.duration_ms) as avg_dur_ms,
			SUM(CASE WHEN agent_steps.status = 'failed' THEN 1 ELSE 0 END) as err_count`).
		Joins("JOIN agent_sessions ON agent_sessions.id = agent_steps.session_id").
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Where("agent_steps.step_type = ?", "act").
		Where("agent_steps.tool_name != ''").
		Group("agent_steps.tool_name").
		Order("call_count DESC").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// AgentStepToolSequences returns visible per-session tool call sequences.
func (r *gormRepository) AgentStepToolSequences(ctx context.Context, userID uuid.UUID) ([]AgentStepToolRow, error) {
	var rows []AgentStepToolRow
	if err := r.db.WithContext(ctx).
		Model(&models.AgentStep{}).
		Select("agent_steps.session_id, agent_steps.tool_name").
		Joins("JOIN agent_sessions ON agent_sessions.id = agent_steps.session_id").
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Where("agent_steps.step_type = ? AND agent_steps.tool_name != ''", "act").
		Order("agent_steps.session_id, agent_steps.step_number").
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListAgentSessionsSince returns agent session rows created since the cutoff.
func (r *gormRepository) ListAgentSessionsSince(ctx context.Context, userID uuid.UUID, since time.Time) ([]AgentSessionTimeseriesRow, error) {
	var rows []AgentSessionTimeseriesRow
	if err := r.db.WithContext(ctx).Model(&models.AgentSession{}).
		Select("created_at, status, total_prompt_tokens, total_completion_tokens").
		Where("user_id = ?", userID).
		Where("created_at >= ?", since).Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListJobsSince returns job rows created since the cutoff.
func (r *gormRepository) ListJobsSince(ctx context.Context, userID uuid.UUID, since time.Time) ([]TimeStatusRow, error) {
	var rows []TimeStatusRow
	if err := r.db.WithContext(ctx).Model(&models.Job{}).
		Select("jobs.created_at, jobs.status").
		Joins("JOIN projects ON projects.id = jobs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Where("jobs.created_at >= ?", since).Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListRoutineRunsSince returns routine run rows created since the cutoff.
func (r *gormRepository) ListRoutineRunsSince(ctx context.Context, userID uuid.UUID, since time.Time) ([]TimeStatusRow, error) {
	var rows []TimeStatusRow
	if err := r.db.WithContext(ctx).Model(&models.RoutineRun{}).
		Select("created_at, status").
		Where("user_id = ?", userID).
		Where("created_at >= ?", since).Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

// ListGenerationRunsSince returns generation run rows created since the cutoff.
func (r *gormRepository) ListGenerationRunsSince(ctx context.Context, userID uuid.UUID, since time.Time) ([]CreatedAtRow, error) {
	var rows []CreatedAtRow
	if err := r.db.WithContext(ctx).Model(&models.GenerationRun{}).
		Select("generation_runs.created_at").
		Joins("JOIN projects ON projects.id = generation_runs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Where("generation_runs.created_at >= ?", since).Find(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}
