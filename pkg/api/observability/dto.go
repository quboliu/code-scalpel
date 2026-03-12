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
