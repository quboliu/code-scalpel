package observability

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"net/url"
	"reflect"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

const stalledThreshold = 15 * time.Minute

// GraphHealthProbe is the graph database health Interface used by observability.
type GraphHealthProbe interface {
	Ping(ctx context.Context) error
}

// ObjectStorageHealthProbe is the object storage health Interface used by observability.
type ObjectStorageHealthProbe interface {
	BucketExists(ctx context.Context) (bool, error)
}

// Service aggregates observability data for the dashboard.
type Service struct {
	db               *gorm.DB
	cfg              config.ObservabilityConfig
	graphProbe       GraphHealthProbe
	objectStoreProbe ObjectStorageHealthProbe
	httpClient       *http.Client
}

// NewService creates a new observability service.
func NewService(db *gorm.DB, cfg config.ObservabilityConfig, graphProbe GraphHealthProbe, objectStoreProbe ObjectStorageHealthProbe) *Service {
	if isNilProbe(graphProbe) {
		graphProbe = nil
	}
	if isNilProbe(objectStoreProbe) {
		objectStoreProbe = nil
	}
	return &Service{
		db:               db,
		cfg:              cfg,
		graphProbe:       graphProbe,
		objectStoreProbe: objectStoreProbe,
		httpClient: &http.Client{
			Timeout: 5 * time.Second,
		},
	}
}

func isNilProbe(probe any) bool {
	if probe == nil {
		return true
	}
	value := reflect.ValueOf(probe)
	switch value.Kind() {
	case reflect.Chan, reflect.Func, reflect.Interface, reflect.Map, reflect.Pointer, reflect.Slice:
		return value.IsNil()
	default:
		return false
	}
}

// GetOverview returns a dashboard-friendly observability snapshot.
func (s *Service) GetOverview(ctx context.Context, userID uuid.UUID) (*OverviewResponse, error) {
	summary, jobs, err := s.collectJobData(ctx, userID)
	if err != nil {
		return nil, err
	}
	generation, err := s.collectGenerationData(ctx, userID)
	if err != nil {
		return nil, err
	}

	projectsTotal, err := s.countProjects(ctx, userID)
	if err != nil {
		return nil, err
	}
	summary.ProjectsTotal = projectsTotal

	services := s.collectServiceStatuses(ctx)
	metrics := s.collectMetricSnapshots(ctx)
	workerPools := s.collectWorkerPools(ctx)

	return &OverviewResponse{
		GeneratedAt: time.Now().UTC().Format(time.RFC3339),
		Summary:     summary,
		Generation:  generation,
		Services:    services,
		Metrics:     metrics,
		WorkerPools: workerPools,
		Jobs:        jobs,
		Links: []QuickLink{
			{
				Label:       "Prometheus",
				Port:        s.cfg.PrometheusPort,
				Description: "Open raw metric explorer and target status",
			},
			{
				Label:       "Grafana",
				Port:        s.cfg.GrafanaPort,
				Description: "Open dashboards for historical trend views",
			},
			{
				Label:       "Neo4j Browser",
				Port:        s.cfg.Neo4jBrowserPort,
				Description: "Inspect graph data and run Cypher queries",
			},
			{
				Label:       "MinIO Console",
				Port:        s.cfg.MinIOConsolePort,
				Description: "Inspect uploaded source archives and objects",
			},
		},
	}, nil
}

// GetSummary returns a lightweight overview for the summary tab.
func (s *Service) GetSummary(ctx context.Context, userID uuid.UUID) (*SummaryResponse, error) {
	summary, _, err := s.collectJobData(ctx, userID)
	if err != nil {
		return nil, err
	}
	projectsTotal, _ := s.countProjects(ctx, userID)
	_ = projectsTotal

	generation, err := s.collectGenerationData(ctx, userID)
	if err != nil {
		return nil, err
	}

	agentBrief, err := s.collectAgentBrief(ctx, userID)
	if err != nil {
		return nil, err
	}
	profileBrief, err := s.collectProfileCardBrief(ctx, userID)
	if err != nil {
		return nil, err
	}

	services := s.collectServiceStatuses(ctx)
	briefServices := make([]ServiceBrief, len(services))
	for i, svc := range services {
		briefServices[i] = ServiceBrief{Name: svc.Name, Status: svc.Status}
	}

	return &SummaryResponse{
		GeneratedAt: time.Now().UTC().Format(time.RFC3339),
		Jobs: JobSummary{
			Total:      summary.JobsTotal,
			Processing: summary.ProcessingJobs,
			Stalled:    summary.StalledJobs,
		},
		Generation: GenerationBrief{
			Total:     generation.Summary.RunsTotal,
			Active:    generation.Summary.ActiveRuns,
			Artifacts: generation.Summary.ArtifactsTotal,
		},
		Agent:        agentBrief,
		ProfileCards: profileBrief,
		Services:     briefServices,
	}, nil
}

// GetAgent returns the agent observability section.
func (s *Service) GetAgent(ctx context.Context, userID uuid.UUID) (*AgentResponse, error) {
	return s.collectAgentData(ctx, userID)
}

// GetProfileCards returns profile-card task observability data.
func (s *Service) GetProfileCards(ctx context.Context, userID uuid.UUID, limit, offset int, status string, staleOnly bool) (*ProfileCardResponse, error) {
	if limit <= 0 {
		limit = 50
	}
	if limit > 100 {
		limit = 100
	}
	if offset < 0 {
		offset = 0
	}
	summary, err := s.collectProfileCardSummary(ctx, userID)
	if err != nil {
		return nil, err
	}
	active, err := s.collectProfileCardJobs(ctx, userID, 50, 0, "", false, true)
	if err != nil {
		return nil, err
	}
	stale, err := s.collectProfileCardJobs(ctx, userID, 50, 0, "", true, false)
	if err != nil {
		return nil, err
	}
	recent, err := s.collectProfileCardJobs(ctx, userID, limit, offset, status, staleOnly, false)
	if err != nil {
		return nil, err
	}
	return &ProfileCardResponse{
		GeneratedAt: time.Now().UTC().Format(time.RFC3339),
		Summary:     summary,
		Active:      active,
		Stale:       stale,
		Recent:      recent,
	}, nil
}

func (s *Service) collectProfileCardBrief(ctx context.Context, userID uuid.UUID) (ProfileCardBrief, error) {
	summary, err := s.collectProfileCardSummary(ctx, userID)
	if err != nil {
		return ProfileCardBrief{}, err
	}
	return ProfileCardBrief{
		Total:      summary.JobsTotal,
		Processing: summary.Processing,
		Stale:      summary.Stale,
		Failed:     summary.Failed,
	}, nil
}

func (s *Service) collectProfileCardSummary(ctx context.Context, userID uuid.UUID) (ProfileCardSummary, error) {
	type statusCount struct {
		Status string
		Count  int64
	}
	var statusCounts []statusCount
	if err := s.profileCardBaseQuery(ctx, userID).
		Select("project_space_profile_jobs.status, COUNT(*) as count").
		Group("project_space_profile_jobs.status").
		Scan(&statusCounts).Error; err != nil {
		return ProfileCardSummary{}, err
	}

	type triggerCount struct {
		TriggerKind string
		Count       int64
	}
	var triggerCounts []triggerCount
	if err := s.profileCardBaseQuery(ctx, userID).
		Select("project_space_profile_jobs.trigger_kind, COUNT(*) as count").
		Group("project_space_profile_jobs.trigger_kind").
		Scan(&triggerCounts).Error; err != nil {
		return ProfileCardSummary{}, err
	}

	var staleCount int64
	cutoff := time.Now().UTC().Add(-s.profileCardStaleAfter())
	if err := s.profileCardBaseQuery(ctx, userID).
		Where("project_space_profile_jobs.status IN ?", []string{models.SpaceProfileJobPending, models.SpaceProfileJobProcessing}).
		Where("COALESCE(project_space_profile_jobs.last_heartbeat_at, project_space_profile_jobs.started_at, project_space_profile_jobs.updated_at) < ?", cutoff).
		Count(&staleCount).Error; err != nil {
		return ProfileCardSummary{}, err
	}

	summary := ProfileCardSummary{}
	for _, sc := range statusCounts {
		summary.JobsTotal += sc.Count
		switch sc.Status {
		case models.SpaceProfileJobPending:
			summary.Pending = sc.Count
		case models.SpaceProfileJobProcessing:
			summary.Processing = sc.Count
		case models.SpaceProfileJobSuccess:
			summary.Success = sc.Count
		case models.SpaceProfileJobFailed:
			summary.Failed = sc.Count
		}
	}

	for _, tc := range triggerCounts {
		switch tc.TriggerKind {
		case models.SpaceProfileTriggerManual:
			summary.ManualTriggers = tc.Count
		case models.SpaceProfileTriggerAuto:
			summary.AutoTriggers = tc.Count
		}
	}

	summary.Stale = staleCount
	return summary, nil
}

func (s *Service) collectProfileCardJobs(ctx context.Context, userID uuid.UUID, limit, offset int, status string, staleOnly bool, activeOnly bool) ([]ObservedProfileCardJob, error) {
	query := s.profileCardBaseQuery(ctx, userID).Preload("Project")
	if status != "" {
		query = query.Where("project_space_profile_jobs.status = ?", status)
	}
	if activeOnly {
		query = query.Where("project_space_profile_jobs.status IN ?", []string{models.SpaceProfileJobPending, models.SpaceProfileJobProcessing})
	}
	if staleOnly {
		cutoff := time.Now().UTC().Add(-s.profileCardStaleAfter())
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
	now := time.Now().UTC()
	out := make([]ObservedProfileCardJob, len(jobs))
	for i := range jobs {
		out[i] = toObservedProfileCardJob(jobs[i], now, s.profileCardStaleAfter())
	}
	return out, nil
}

func (s *Service) profileCardBaseQuery(ctx context.Context, userID uuid.UUID) *gorm.DB {
	return s.db.WithContext(ctx).
		Model(&models.ProjectSpaceProfileJob{}).
		Joins("JOIN projects ON projects.id = project_space_profile_jobs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm())
}

func (s *Service) profileCardStaleAfter() time.Duration {
	return 6 * time.Minute
}

func (s *Service) collectAgentBrief(ctx context.Context, userID uuid.UUID) (AgentBrief, error) {
	var total, active, success int64
	var totalTokens int64

	base := s.db.WithContext(ctx).Model(&models.AgentSession{}).
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm())

	if err := base.Count(&total).Error; err != nil {
		return AgentBrief{}, err
	}
	base.Where("agent_sessions.status = ?", "running").Count(&active)
	base2 := s.db.WithContext(ctx).Model(&models.AgentSession{}).
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Where("agent_sessions.status = ?", "success")
	base2.Count(&success)

	// Sum tokens
	s.db.WithContext(ctx).Model(&models.AgentSession{}).
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Select("COALESCE(SUM(total_prompt_tokens + total_completion_tokens), 0)").
		Scan(&totalTokens)

	var successRate float64
	completed := total - active
	if completed > 0 {
		successRate = float64(success) / float64(completed)
	}

	return AgentBrief{
		Total:       total,
		Active:      active,
		SuccessRate: successRate,
		TotalTokens: totalTokens,
	}, nil
}

func (s *Service) collectAgentData(ctx context.Context, userID uuid.UUID) (*AgentResponse, error) {
	var sessions []models.AgentSession
	err := s.db.WithContext(ctx).Model(&models.AgentSession{}).
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Preload("Project").
		Order("agent_sessions.created_at DESC").
		Find(&sessions).Error
	if err != nil {
		return nil, err
	}

	// Build summary
	var summary AgentSectionSummary
	summary.SessionsTotal = int64(len(sessions))
	var totalDuration int64
	var totalSteps int64
	for i := range sessions {
		sess := &sessions[i]
		switch sess.Status {
		case models.AgentStatusRunning:
			summary.SessionsActive++
		case models.AgentStatusSuccess:
			summary.SessionsSuccess++
		case models.AgentStatusFailed:
			summary.SessionsFailed++
		}
		totalDuration += int64(sess.TotalDurationMs)
		totalSteps += int64(sess.StepCount)
		summary.TotalPromptTokens += int64(sess.TotalPromptTokens)
		summary.TotalCompletionTokens += int64(sess.TotalCompletionTokens)
	}
	completed := summary.SessionsTotal - summary.SessionsActive
	if completed > 0 {
		summary.SuccessRate = float64(summary.SessionsSuccess) / float64(completed)
		summary.AvgDurationMs = float64(totalDuration) / float64(completed)
		summary.AvgStepCount = float64(totalSteps) / float64(completed)
	}

	// Collect tool call stats from agent_steps
	toolStats, err := s.collectToolCallStats(ctx, userID)
	if err != nil {
		return nil, err
	}

	// Collect common workflows
	workflows := s.collectWorkflowPatterns(ctx, userID)

	// Tokens by phase from Prometheus (plan vs synthesize)
	tokensByPhase := map[string]int64{
		"plan":       int64(summary.TotalPromptTokens),
		"synthesize": int64(summary.TotalCompletionTokens),
	}

	// Recent sessions (limit 20)
	recent := make([]ObservedAgentSession, 0, min(20, len(sessions)))
	for i := range sessions {
		if len(recent) >= 20 {
			break
		}
		recent = append(recent, toObservedAgentSession(sessions[i]))
	}

	return &AgentResponse{
		GeneratedAt:   time.Now().UTC().Format(time.RFC3339),
		Summary:       summary,
		ToolStats:     toolStats,
		Workflows:     workflows,
		TokensByPhase: tokensByPhase,
		Recent:        recent,
	}, nil
}

func (s *Service) collectToolCallStats(ctx context.Context, userID uuid.UUID) ([]ToolCallStats, error) {
	type toolRow struct {
		ToolName  string  `gorm:"column:tool_name"`
		CallCount int64   `gorm:"column:call_count"`
		AvgDurMs  float64 `gorm:"column:avg_dur_ms"`
		ErrCount  int64   `gorm:"column:err_count"`
	}
	var rows []toolRow
	err := s.db.WithContext(ctx).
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
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}

	stats := make([]ToolCallStats, len(rows))
	for i, r := range rows {
		var errRate float64
		if r.CallCount > 0 {
			errRate = float64(r.ErrCount) / float64(r.CallCount)
		}
		stats[i] = ToolCallStats{
			ToolName:      r.ToolName,
			CallCount:     r.CallCount,
			AvgDurationMs: r.AvgDurMs,
			ErrorCount:    r.ErrCount,
			ErrorRate:     errRate,
		}
	}
	return stats, nil
}

func (s *Service) collectWorkflowPatterns(ctx context.Context, userID uuid.UUID) []WorkflowPattern {
	// Get tool sequences per session
	type stepRow struct {
		SessionID string `gorm:"column:session_id"`
		ToolName  string `gorm:"column:tool_name"`
	}
	var rows []stepRow
	s.db.WithContext(ctx).
		Model(&models.AgentStep{}).
		Select("agent_steps.session_id, agent_steps.tool_name").
		Joins("JOIN agent_sessions ON agent_sessions.id = agent_steps.session_id").
		Joins("LEFT JOIN projects ON projects.id = agent_sessions.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Where("agent_steps.step_type = ? AND agent_steps.tool_name != ''", "act").
		Order("agent_steps.session_id, agent_steps.step_number").
		Scan(&rows)

	// Group by session
	sessionTools := map[string][]string{}
	for _, r := range rows {
		sessionTools[r.SessionID] = append(sessionTools[r.SessionID], r.ToolName)
	}

	// Count sequence patterns
	patternCounts := map[string]int{}
	patternSeqs := map[string][]string{}
	for _, tools := range sessionTools {
		key := strings.Join(tools, " → ")
		patternCounts[key]++
		patternSeqs[key] = tools
	}

	// Sort by count, take top 10
	type kv struct {
		key   string
		count int
	}
	var sorted []kv
	for k, v := range patternCounts {
		sorted = append(sorted, kv{k, v})
	}
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].count > sorted[j].count })

	result := make([]WorkflowPattern, 0, min(10, len(sorted)))
	for i, s := range sorted {
		if i >= 10 {
			break
		}
		result = append(result, WorkflowPattern{
			Sequence: patternSeqs[s.key],
			Count:    s.count,
		})
	}
	return result
}

func toObservedAgentSession(s models.AgentSession) ObservedAgentSession {
	observed := ObservedAgentSession{
		ID:                    s.ID.String(),
		ProjectID:             s.ProjectID.String(),
		ProjectName:           s.Project.Name,
		TaskType:              s.TaskType,
		Strategy:              s.Strategy,
		Status:                string(s.Status),
		StepCount:             s.StepCount,
		TotalDurationMs:       s.TotalDurationMs,
		TotalToolCalls:        s.TotalToolCalls,
		TotalToolErrors:       s.TotalToolErrors,
		TotalPromptTokens:     s.TotalPromptTokens,
		TotalCompletionTokens: s.TotalCompletionTokens,
		ErrorMessage:          s.ErrorMsg,
		CreatedAt:             s.CreatedAt.UTC().Format(time.RFC3339),
	}
	if s.CompletedAt != nil {
		completed := s.CompletedAt.UTC().Format(time.RFC3339)
		observed.CompletedAt = &completed
	}
	return observed
}

func toObservedProfileCardJob(job models.ProjectSpaceProfileJob, now time.Time, staleAfter time.Duration) ObservedProfileCardJob {
	sessionID := uuidPtrString(job.SessionID)
	startedAt := timePtrString(job.StartedAt)
	completedAt := timePtrString(job.CompletedAt)
	heartbeatAt := timePtrString(job.LastHeartbeatAt)
	isStale := isProfileCardJobStale(job, now, staleAfter)
	lastSeen := job.CreatedAt
	if job.UpdatedAt.After(lastSeen) {
		lastSeen = job.UpdatedAt
	}
	if job.StartedAt != nil && job.StartedAt.After(lastSeen) {
		lastSeen = *job.StartedAt
	}
	if job.LastHeartbeatAt != nil && job.LastHeartbeatAt.After(lastSeen) {
		lastSeen = *job.LastHeartbeatAt
	}
	return ObservedProfileCardJob{
		ID:              job.ID.String(),
		ProjectID:       job.ProjectID.String(),
		ProjectName:     job.Project.Name,
		SourceJobID:     job.SourceJobID.String(),
		SessionID:       sessionID,
		Locale:          profileJobLocale(job),
		Status:          job.Status,
		TriggerKind:     job.TriggerKind,
		LastPhase:       job.LastPhase,
		Attempts:        job.Attempts,
		IsStale:         isStale,
		CanRetry:        job.Status == models.SpaceProfileJobFailed || isStale,
		LastError:       job.LastError,
		CreatedAt:       job.CreatedAt.UTC().Format(time.RFC3339),
		StartedAt:       startedAt,
		CompletedAt:     completedAt,
		LastHeartbeatAt: heartbeatAt,
		AgeSeconds:      int64(now.Sub(lastSeen).Seconds()),
	}
}

func isProfileCardJobStale(job models.ProjectSpaceProfileJob, now time.Time, staleAfter time.Duration) bool {
	if job.Status != models.SpaceProfileJobPending && job.Status != models.SpaceProfileJobProcessing {
		return false
	}
	lastSeen := job.UpdatedAt
	if job.StartedAt != nil && job.StartedAt.After(lastSeen) {
		lastSeen = *job.StartedAt
	}
	if job.LastHeartbeatAt != nil && job.LastHeartbeatAt.After(lastSeen) {
		lastSeen = *job.LastHeartbeatAt
	}
	return now.Sub(lastSeen) > staleAfter
}

func profileJobLocale(job models.ProjectSpaceProfileJob) string {
	if job.Locale != "" {
		return job.Locale
	}
	parts := strings.Split(job.IdempotencyKey, ":")
	if len(parts) >= 3 {
		return parts[2]
	}
	return ""
}

func uuidPtrString(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}

func timePtrString(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := t.UTC().Format(time.RFC3339)
	return &s
}

func (s *Service) collectWorkerPools(ctx context.Context) []WorkerPoolSnapshot {
	languages := []string{"go", "java", "rust"}
	result := make([]WorkerPoolSnapshot, 0, len(languages))

	for _, language := range languages {
		poolSize, okPool := s.queryPrometheusScalar(ctx, fmt.Sprintf(`sum(codescalpel_worker_pool_size{language=%q})`, language))
		busy, okBusy := s.queryPrometheusScalar(ctx, fmt.Sprintf(`sum(codescalpel_worker_pool_busy{language=%q})`, language))
		target, okTarget := s.queryPrometheusScalar(ctx, fmt.Sprintf(`sum(codescalpel_worker_pool_target{language=%q})`, language))
		queueDepth, okQueue := s.queryPrometheusScalar(ctx, fmt.Sprintf(`sum(codescalpel_worker_job_queue_depth{language=%q})`, language))

		result = append(result, WorkerPoolSnapshot{
			Language:   language,
			PoolSize:   poolSize,
			Busy:       busy,
			Target:     target,
			QueueDepth: queueDepth,
			Available:  okPool && okBusy && okTarget && okQueue,
		})
	}

	return result
}

func (s *Service) collectGenerationData(ctx context.Context, userID uuid.UUID) (GenerationSection, error) {
	var runs []models.GenerationRun
	err := s.db.WithContext(ctx).
		Model(&models.GenerationRun{}).
		Joins("JOIN projects ON projects.id = generation_runs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Preload("Project").
		Preload("DiagramSet").
		Order("generation_runs.created_at DESC").
		Find(&runs).Error
	if err != nil {
		return GenerationSection{}, err
	}

	summary := GenerationSummary{
		RunsTotal: int64(len(runs)),
	}
	recent := make([]ObservedGenerationRun, 0, min(10, len(runs)))
	recentIDs := make([]uuid.UUID, 0, min(10, len(runs)))

	for idx := range runs {
		run := runs[idx]
		switch run.Status {
		case "pending":
			summary.PendingRuns++
		case "planning", "running", "validating":
			summary.ActiveRuns++
		case "success":
			summary.SuccessRuns++
		case "failed":
			summary.FailedRuns++
		case "canceled":
			summary.CancelledRuns++
		}

		if len(recentIDs) < 10 {
			recentIDs = append(recentIDs, run.ID)
		}
	}

	artifactCounts, err := s.countArtifactsByRunIDs(ctx, recentIDs)
	if err != nil {
		return GenerationSection{}, err
	}

	for idx := range runs {
		if len(recent) >= 10 {
			break
		}
		recent = append(recent, toObservedGenerationRun(runs[idx], artifactCounts[runs[idx].ID]))
	}

	artifactsTotal, err := s.countArtifacts(ctx, userID)
	if err != nil {
		return GenerationSection{}, err
	}
	summary.ArtifactsTotal = artifactsTotal

	return GenerationSection{
		Summary: summary,
		Metrics: s.collectGenerationMetricSnapshots(ctx),
		Recent:  recent,
	}, nil
}

func (s *Service) countProjects(ctx context.Context, userID uuid.UUID) (int64, error) {
	var total int64
	if err := s.db.WithContext(ctx).
		Model(&models.Project{}).
		Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Distinct("id").
		Count(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

func (s *Service) collectJobData(ctx context.Context, userID uuid.UUID) (Summary, JobSection, error) {
	var jobs []models.Job
	err := s.db.WithContext(ctx).
		Model(&models.Job{}).
		Joins("JOIN projects ON projects.id = jobs.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Preload("Project").
		Order("jobs.created_at DESC").
		Find(&jobs).Error
	if err != nil {
		return Summary{}, JobSection{}, err
	}

	summary := Summary{}
	statusCounts := map[string]int64{}
	languageCounts := map[string]int64{}
	recent := make([]ObservedJob, 0, min(12, len(jobs)))
	stalled := make([]ObservedJob, 0)
	activeLanguages := map[string]struct{}{}

	now := time.Now()
	for idx := range jobs {
		job := jobs[idx]
		status := string(job.Status)
		languageCounts[job.Language]++
		statusCounts[status]++
		activeLanguages[job.Language] = struct{}{}

		switch job.Status {
		case models.JobStatusPending:
			summary.PendingJobs++
			if now.Sub(job.CreatedAt) > stalledThreshold {
				stalled = append(stalled, toObservedJob(job))
			}
		case models.JobStatusProcessing:
			summary.ProcessingJobs++
			if job.StartedAt != nil && now.Sub(*job.StartedAt) > stalledThreshold {
				stalled = append(stalled, toObservedJob(job))
			}
		case models.JobStatusSuccess:
			summary.SuccessJobs++
		case models.JobStatusFailed:
			summary.FailedJobs++
		case models.JobStatusTimeout:
			summary.TimeoutJobs++
		}

		if len(recent) < 12 {
			recent = append(recent, toObservedJob(job))
		}
	}

	summary.JobsTotal = int64(len(jobs))
	summary.StalledJobs = int64(len(stalled))
	summary.ActiveLanguages = len(activeLanguages)

	return summary, JobSection{
		ByStatus:   mapCounts(statusCounts),
		ByLanguage: mapCounts(languageCounts),
		Recent:     recent,
		Stalled:    stalled,
	}, nil
}

func toObservedJob(job models.Job) ObservedJob {
	observed := ObservedJob{
		ID:           job.ID.String(),
		ProjectID:    job.ProjectID.String(),
		ProjectName:  job.Project.Name,
		Status:       string(job.Status),
		Language:     job.Language,
		Progress:     job.Progress,
		Attempts:     job.Attempts,
		ErrorMessage: job.ErrorMessage,
		CreatedAt:    job.CreatedAt.UTC().Format(time.RFC3339),
	}
	if job.StartedAt != nil {
		started := job.StartedAt.UTC().Format(time.RFC3339)
		observed.StartedAt = &started
	}
	if job.CompletedAt != nil {
		completed := job.CompletedAt.UTC().Format(time.RFC3339)
		observed.CompletedAt = &completed
	}
	return observed
}

func toObservedGenerationRun(run models.GenerationRun, artifactCount int64) ObservedGenerationRun {
	observed := ObservedGenerationRun{
		ID:            run.ID.String(),
		ProjectID:     run.ProjectID.String(),
		ProjectName:   run.Project.Name,
		Status:        run.Status,
		Mode:          run.Mode,
		TargetKind:    run.TargetKind,
		TemplateName:  run.DiagramSet.Name,
		ModelProvider: run.ModelProvider,
		ModelName:     run.ModelName,
		ArtifactCount: artifactCount,
		ErrorMessage:  run.ErrorMessage,
		CreatedAt:     run.CreatedAt.UTC().Format(time.RFC3339),
	}
	if run.StartedAt != nil {
		started := run.StartedAt.UTC().Format(time.RFC3339)
		observed.StartedAt = &started
	}
	if run.CompletedAt != nil {
		completed := run.CompletedAt.UTC().Format(time.RFC3339)
		observed.CompletedAt = &completed
	}
	return observed
}

func mapCounts(values map[string]int64) []StatusCount {
	result := make([]StatusCount, 0, len(values))
	for key, count := range values {
		result = append(result, StatusCount{Key: key, Count: count})
	}
	sort.Slice(result, func(i, j int) bool {
		if result[i].Count == result[j].Count {
			return result[i].Key < result[j].Key
		}
		return result[i].Count > result[j].Count
	})
	return result
}

func (s *Service) collectServiceStatuses(ctx context.Context) []ServiceStatus {
	statuses := []ServiceStatus{
		{Key: "api", Name: "API Server", Status: "up", Detail: "Current request served by API server"},
	}

	statuses = append(statuses,
		s.checkPostgres(ctx),
		s.checkNeo4j(ctx),
		s.checkMinIO(ctx),
		s.checkPrometheus(ctx),
		s.checkGenerationWorker(ctx),
	)

	return statuses
}

func (s *Service) checkPostgres(ctx context.Context) ServiceStatus {
	sqlDB, err := s.db.DB()
	if err != nil {
		return ServiceStatus{Key: "postgres", Name: "PostgreSQL", Status: "down", Detail: err.Error()}
	}
	if err := sqlDB.PingContext(ctx); err != nil {
		return ServiceStatus{Key: "postgres", Name: "PostgreSQL", Status: "down", Detail: err.Error()}
	}
	return ServiceStatus{Key: "postgres", Name: "PostgreSQL", Status: "up", Detail: "Business database reachable"}
}

func (s *Service) checkNeo4j(ctx context.Context) ServiceStatus {
	if s.graphProbe == nil {
		return ServiceStatus{Key: "neo4j", Name: "Neo4j", Status: "unknown", Detail: "Client disabled"}
	}
	if err := s.graphProbe.Ping(ctx); err != nil {
		return ServiceStatus{Key: "neo4j", Name: "Neo4j", Status: "down", Detail: err.Error(), Port: s.cfg.Neo4jBrowserPort}
	}
	return ServiceStatus{Key: "neo4j", Name: "Neo4j", Status: "up", Detail: "Graph database reachable", Port: s.cfg.Neo4jBrowserPort}
}

func (s *Service) checkMinIO(ctx context.Context) ServiceStatus {
	if s.objectStoreProbe == nil {
		return ServiceStatus{Key: "minio", Name: "MinIO/S3", Status: "unknown", Detail: "Client disabled"}
	}
	exists, err := s.objectStoreProbe.BucketExists(ctx)
	if err != nil {
		return ServiceStatus{Key: "minio", Name: "MinIO/S3", Status: "down", Detail: err.Error(), Port: s.cfg.MinIOConsolePort}
	}
	if !exists {
		return ServiceStatus{Key: "minio", Name: "MinIO/S3", Status: "degraded", Detail: "Bucket missing", Port: s.cfg.MinIOConsolePort}
	}
	return ServiceStatus{Key: "minio", Name: "MinIO/S3", Status: "up", Detail: "Bucket reachable", Port: s.cfg.MinIOConsolePort}
}

func (s *Service) checkPrometheus(ctx context.Context) ServiceStatus {
	return s.checkHTTPService(ctx, "prometheus", "Prometheus", s.cfg.PrometheusURL, s.cfg.PrometheusPort, "/-/ready", "Metrics backend ready")
}

func (s *Service) checkGenerationWorker(ctx context.Context) ServiceStatus {
	return s.checkHTTPService(ctx, "generation_worker", "Generation Worker", s.cfg.GenerationWorkerURL, s.cfg.GenerationWorkerPort, "/ready", "Generation executor ready")
}

func (s *Service) collectMetricSnapshots(ctx context.Context) []MetricSnapshot {
	queries := []MetricSnapshot{
		{Key: "http_rps", Label: "API request rate", Unit: "req/s", Query: "sum(rate(codescalpel_http_requests_total[5m]))"},
		{Key: "http_p95", Label: "API p95 latency", Unit: "s", Query: "histogram_quantile(0.95, sum(rate(codescalpel_http_request_duration_seconds_bucket[5m])) by (le))"},
		{Key: "http_inflight", Label: "HTTP in-flight", Unit: "req", Query: "codescalpel_http_requests_in_flight"},
		{Key: "jobs_in_progress", Label: "Worker jobs in progress", Unit: "jobs", Query: "sum(codescalpel_worker_jobs_in_progress)"},
		{Key: "queue_depth", Label: "Queue depth", Unit: "jobs", Query: "sum(codescalpel_worker_job_queue_depth)"},
		{Key: "job_success_1h", Label: "Successful jobs (1h)", Unit: "jobs", Query: "sum(increase(codescalpel_worker_jobs_processed_total{status=\"success\"}[1h]))"},
		{Key: "job_failed_1h", Label: "Failed jobs (1h)", Unit: "jobs", Query: "sum(increase(codescalpel_worker_jobs_processed_total{status=\"failed\"}[1h]))"},
		{Key: "graph_nodes", Label: "Graph nodes written", Unit: "nodes", Query: "sum(codescalpel_graph_nodes_written_total)"},
		{Key: "graph_edges", Label: "Graph edges written", Unit: "edges", Query: "sum(codescalpel_graph_edges_written_total)"},
	}

	for idx := range queries {
		value, available := s.queryPrometheusScalar(ctx, queries[idx].Query)
		queries[idx].Value = value
		queries[idx].Available = available
	}

	return queries
}

func (s *Service) collectGenerationMetricSnapshots(ctx context.Context) []MetricSnapshot {
	queries := []MetricSnapshot{
		{Key: "generation_in_progress", Label: "Generation runs in progress", Unit: "runs", Query: "sum(codescalpel_generation_runs_in_progress)"},
		{Key: "generation_queue_depth", Label: "Generation queue depth", Unit: "runs", Query: "sum(codescalpel_generation_run_queue_depth)"},
		{Key: "generation_success_1h", Label: "Successful generation runs (1h)", Unit: "runs", Query: "sum(increase(codescalpel_generation_runs_processed_total{status=\"success\"}[1h]))"},
		{Key: "generation_failed_1h", Label: "Failed generation runs (1h)", Unit: "runs", Query: "sum(increase(codescalpel_generation_runs_processed_total{status=\"failed\"}[1h]))"},
		{Key: "generation_p95", Label: "Generation p95 latency", Unit: "s", Query: "histogram_quantile(0.95, sum(rate(codescalpel_generation_run_duration_seconds_bucket[5m])) by (le))"},
	}

	for idx := range queries {
		value, available := s.queryPrometheusScalar(ctx, queries[idx].Query)
		queries[idx].Value = value
		queries[idx].Available = available
	}

	return queries
}

func (s *Service) countArtifacts(ctx context.Context, userID uuid.UUID) (int64, error) {
	var total int64
	err := s.db.WithContext(ctx).
		Model(&models.GenerationArtifact{}).
		Joins("JOIN projects ON projects.id = generation_artifacts.project_id").
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "projects", PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
		Count(&total).Error
	if err != nil {
		return 0, err
	}
	return total, nil
}

func (s *Service) countArtifactsByRunIDs(ctx context.Context, runIDs []uuid.UUID) (map[uuid.UUID]int64, error) {
	counts := make(map[uuid.UUID]int64, len(runIDs))
	if len(runIDs) == 0 {
		return counts, nil
	}

	var rows []struct {
		GenerationRunID uuid.UUID `gorm:"column:generation_run_id"`
		Count           int64     `gorm:"column:count"`
	}
	err := s.db.WithContext(ctx).
		Model(&models.GenerationArtifact{}).
		Select("generation_run_id, COUNT(*) AS count").
		Where("generation_run_id IN ?", runIDs).
		Group("generation_run_id").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}

	for _, row := range rows {
		counts[row.GenerationRunID] = row.Count
	}
	return counts, nil
}

func (s *Service) checkHTTPService(ctx context.Context, key, name, baseURL string, publicPort int, readyPath, successDetail string) ServiceStatus {
	if strings.TrimSpace(baseURL) == "" {
		return ServiceStatus{Key: key, Name: name, Status: "unknown", Detail: "URL not configured", Port: publicPort}
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(baseURL, "/")+readyPath, nil)
	if err != nil {
		return ServiceStatus{Key: key, Name: name, Status: "down", Detail: err.Error(), Port: publicPort}
	}

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return ServiceStatus{Key: key, Name: name, Status: "down", Detail: err.Error(), Port: publicPort}
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return ServiceStatus{Key: key, Name: name, Status: "degraded", Detail: resp.Status, Port: publicPort}
	}
	return ServiceStatus{Key: key, Name: name, Status: "up", Detail: successDetail, Port: publicPort}
}

func (s *Service) queryPrometheusScalar(ctx context.Context, expr string) (float64, bool) {
	if strings.TrimSpace(s.cfg.PrometheusURL) == "" {
		return 0, false
	}

	base := strings.TrimRight(s.cfg.PrometheusURL, "/") + "/api/v1/query"
	queryURL := base + "?query=" + url.QueryEscape(expr)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, queryURL, nil)
	if err != nil {
		return 0, false
	}

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return 0, false
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return 0, false
	}

	var promResp struct {
		Status string `json:"status"`
		Data   struct {
			ResultType string `json:"resultType"`
			Result     []struct {
				Value []any `json:"value"`
			} `json:"result"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&promResp); err != nil {
		return 0, false
	}
	if promResp.Status != "success" || len(promResp.Data.Result) == 0 || len(promResp.Data.Result[0].Value) < 2 {
		return 0, false
	}

	raw := fmt.Sprintf("%v", promResp.Data.Result[0].Value[1])
	var value float64
	if _, err := fmt.Sscanf(raw, "%f", &value); err != nil {
		return 0, false
	}
	if math.IsNaN(value) || math.IsInf(value, 0) {
		return 0, false
	}
	return value, true
}
