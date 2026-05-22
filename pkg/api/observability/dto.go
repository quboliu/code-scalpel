package observability

// OverviewResponse is the top-level observability response.
type OverviewResponse struct {
	GeneratedAt string               `json:"generated_at"`
	Summary     Summary              `json:"summary"`
	Generation  GenerationSection    `json:"generation"`
	Services    []ServiceStatus      `json:"services"`
	Metrics     []MetricSnapshot     `json:"metrics"`
	WorkerPools []WorkerPoolSnapshot `json:"worker_pools"`
	Jobs        JobSection           `json:"jobs"`
	Links       []QuickLink          `json:"links"`
}

// Summary contains top-level counters.
type Summary struct {
	ProjectsTotal   int64 `json:"projects_total"`
	JobsTotal       int64 `json:"jobs_total"`
	PendingJobs     int64 `json:"pending_jobs"`
	ProcessingJobs  int64 `json:"processing_jobs"`
	SuccessJobs     int64 `json:"success_jobs"`
	FailedJobs      int64 `json:"failed_jobs"`
	TimeoutJobs     int64 `json:"timeout_jobs"`
	StalledJobs     int64 `json:"stalled_jobs"`
	ActiveLanguages int   `json:"active_languages"`
}

// ServiceStatus describes a dependency's health.
type ServiceStatus struct {
	Key    string `json:"key"`
	Name   string `json:"name"`
	Status string `json:"status"`
	Detail string `json:"detail,omitempty"`
	Port   int    `json:"port,omitempty"`
}

// MetricSnapshot stores a single derived metric.
type MetricSnapshot struct {
	Key       string  `json:"key"`
	Label     string  `json:"label"`
	Value     float64 `json:"value"`
	Unit      string  `json:"unit"`
	Query     string  `json:"query,omitempty"`
	Available bool    `json:"available"`
}

// WorkerPoolSnapshot stores worker pool status for a single language.
type WorkerPoolSnapshot struct {
	Language   string  `json:"language"`
	PoolSize   float64 `json:"pool_size"`
	Busy       float64 `json:"busy"`
	Target     float64 `json:"target"`
	QueueDepth float64 `json:"queue_depth"`
	Available  bool    `json:"available"`
}

// QuickLink is a useful observability entrypoint.
type QuickLink struct {
	Label       string `json:"label"`
	Port        int    `json:"port"`
	Path        string `json:"path,omitempty"`
	Description string `json:"description"`
}

// JobSection groups recent and stalled jobs.
type JobSection struct {
	ByStatus   []StatusCount `json:"by_status"`
	ByLanguage []StatusCount `json:"by_language"`
	Recent     []ObservedJob `json:"recent"`
	Stalled    []ObservedJob `json:"stalled"`
}

// StatusCount is a simple key/value count structure.
type StatusCount struct {
	Key   string `json:"key"`
	Count int64  `json:"count"`
}

// ObservedJob is a job entry tuned for observability views.
type ObservedJob struct {
	ID           string  `json:"id"`
	ProjectID    string  `json:"project_id"`
	ProjectName  string  `json:"project_name"`
	Status       string  `json:"status"`
	Language     string  `json:"language"`
	Progress     int     `json:"progress"`
	Attempts     int     `json:"attempts"`
	ErrorMessage string  `json:"error_message,omitempty"`
	CreatedAt    string  `json:"created_at"`
	StartedAt    *string `json:"started_at,omitempty"`
	CompletedAt  *string `json:"completed_at,omitempty"`
}

// GenerationSection groups generation-specific observability data.
type GenerationSection struct {
	Summary GenerationSummary       `json:"summary"`
	Metrics []MetricSnapshot        `json:"metrics"`
	Recent  []ObservedGenerationRun `json:"recent"`
}

// SummaryResponse is the lightweight overview returned by /observability/summary.
type SummaryResponse struct {
	GeneratedAt  string           `json:"generated_at"`
	Jobs         JobSummary       `json:"jobs"`
	Generation   GenerationBrief  `json:"generation"`
	Agent        AgentBrief       `json:"agent"`
	ProfileCards ProfileCardBrief `json:"profile_cards"`
	Services     []ServiceBrief   `json:"services"`
}

// JobSummary contains top-level job counters for the summary view.
type JobSummary struct {
	Total      int64 `json:"total"`
	Processing int64 `json:"processing"`
	Stalled    int64 `json:"stalled"`
}

// GenerationBrief contains top-level generation counters for the summary view.
type GenerationBrief struct {
	Total     int64 `json:"total"`
	Active    int64 `json:"active"`
	Artifacts int64 `json:"artifacts"`
}

// AgentBrief contains top-level agent counters for the summary view.
type AgentBrief struct {
	Total       int64   `json:"total"`
	Active      int64   `json:"active"`
	SuccessRate float64 `json:"success_rate"`
	TotalTokens int64   `json:"total_tokens"`
}

// ProfileCardBrief contains top-level profile-card counters for the summary view.
type ProfileCardBrief struct {
	Total      int64 `json:"total"`
	Processing int64 `json:"processing"`
	Stale      int64 `json:"stale"`
	Failed     int64 `json:"failed"`
}

// ServiceBrief is a minimal service status for the summary view.
type ServiceBrief struct {
	Name   string `json:"name"`
	Status string `json:"status"`
}

// AgentResponse is returned by /observability/agent.
type AgentResponse struct {
	GeneratedAt   string                 `json:"generated_at"`
	Summary       AgentSectionSummary    `json:"summary"`
	ToolStats     []ToolCallStats        `json:"tool_stats"`
	Workflows     []WorkflowPattern      `json:"workflows"`
	TokensByPhase map[string]int64       `json:"tokens_by_phase"`
	Recent        []ObservedAgentSession `json:"recent"`
}

// ProfileCardResponse is returned by /observability/profile-cards.
type ProfileCardResponse struct {
	GeneratedAt string                   `json:"generated_at"`
	Summary     ProfileCardSummary       `json:"summary"`
	Active      []ObservedProfileCardJob `json:"active"`
	Stale       []ObservedProfileCardJob `json:"stale"`
	Recent      []ObservedProfileCardJob `json:"recent"`
}

type ProfileCardSummary struct {
	JobsTotal      int64 `json:"jobs_total"`
	Pending        int64 `json:"pending"`
	Processing     int64 `json:"processing"`
	Success        int64 `json:"success"`
	Failed         int64 `json:"failed"`
	Stale          int64 `json:"stale"`
	ManualTriggers int64 `json:"manual_triggers"`
	AutoTriggers   int64 `json:"auto_triggers"`
}

type ObservedProfileCardJob struct {
	ID              string  `json:"id"`
	ProjectID       string  `json:"project_id"`
	ProjectName     string  `json:"project_name"`
	SourceJobID     string  `json:"source_job_id"`
	SessionID       *string `json:"session_id,omitempty"`
	Locale          string  `json:"locale"`
	Status          string  `json:"status"`
	TriggerKind     string  `json:"trigger_kind"`
	LastPhase       string  `json:"last_phase"`
	Attempts        int     `json:"attempts"`
	IsStale         bool    `json:"is_stale"`
	CanRetry        bool    `json:"can_retry"`
	LastError       string  `json:"last_error,omitempty"`
	CreatedAt       string  `json:"created_at"`
	StartedAt       *string `json:"started_at,omitempty"`
	CompletedAt     *string `json:"completed_at,omitempty"`
	LastHeartbeatAt *string `json:"last_heartbeat_at,omitempty"`
	AgeSeconds      int64   `json:"age_seconds"`
}

// AgentSectionSummary contains aggregate agent session metrics.
type AgentSectionSummary struct {
	SessionsTotal         int64   `json:"sessions_total"`
	SessionsActive        int64   `json:"sessions_active"`
	SessionsSuccess       int64   `json:"sessions_success"`
	SessionsFailed        int64   `json:"sessions_failed"`
	SuccessRate           float64 `json:"success_rate"`
	AvgDurationMs         float64 `json:"avg_duration_ms"`
	AvgStepCount          float64 `json:"avg_step_count"`
	TotalPromptTokens     int64   `json:"total_prompt_tokens"`
	TotalCompletionTokens int64   `json:"total_completion_tokens"`
}

// ToolCallStats holds aggregated per-tool metrics.
type ToolCallStats struct {
	ToolName      string  `json:"tool_name"`
	CallCount     int64   `json:"call_count"`
	AvgDurationMs float64 `json:"avg_duration_ms"`
	ErrorCount    int64   `json:"error_count"`
	ErrorRate     float64 `json:"error_rate"`
}

// WorkflowPattern represents a common tool-call sequence.
type WorkflowPattern struct {
	Sequence []string `json:"sequence"`
	Count    int      `json:"count"`
}

// ObservedAgentSession is a session entry tuned for observability views.
type ObservedAgentSession struct {
	ID                    string  `json:"id"`
	ProjectID             string  `json:"project_id"`
	ProjectName           string  `json:"project_name"`
	TaskType              string  `json:"task_type"`
	Strategy              string  `json:"strategy"`
	Status                string  `json:"status"`
	StepCount             int     `json:"step_count"`
	TotalDurationMs       int     `json:"total_duration_ms"`
	TotalToolCalls        int     `json:"total_tool_calls"`
	TotalToolErrors       int     `json:"total_tool_errors"`
	TotalPromptTokens     int     `json:"total_prompt_tokens"`
	TotalCompletionTokens int     `json:"total_completion_tokens"`
	ErrorMessage          string  `json:"error_message,omitempty"`
	CreatedAt             string  `json:"created_at"`
	CompletedAt           *string `json:"completed_at,omitempty"`
}

// GenerationSummary contains generation lifecycle counters.
type GenerationSummary struct {
	RunsTotal      int64 `json:"runs_total"`
	PendingRuns    int64 `json:"pending_runs"`
	ActiveRuns     int64 `json:"active_runs"`
	SuccessRuns    int64 `json:"success_runs"`
	FailedRuns     int64 `json:"failed_runs"`
	CancelledRuns  int64 `json:"cancelled_runs"`
	ArtifactsTotal int64 `json:"artifacts_total"`
}

// ObservedGenerationRun is a generation entry tuned for observability views.
type ObservedGenerationRun struct {
	ID            string  `json:"id"`
	ProjectID     string  `json:"project_id"`
	ProjectName   string  `json:"project_name"`
	Status        string  `json:"status"`
	Mode          string  `json:"mode"`
	TargetKind    string  `json:"target_kind"`
	TemplateName  string  `json:"template_name"`
	ModelProvider string  `json:"model_provider,omitempty"`
	ModelName     string  `json:"model_name,omitempty"`
	ArtifactCount int64   `json:"artifact_count"`
	ErrorMessage  string  `json:"error_message,omitempty"`
	CreatedAt     string  `json:"created_at"`
	StartedAt     *string `json:"started_at,omitempty"`
	CompletedAt   *string `json:"completed_at,omitempty"`
}
