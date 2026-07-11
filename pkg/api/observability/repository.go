package observability

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// ProfileCardStatusCount is one (status, count) row from a GROUP BY status
// aggregate over project_space_profile_jobs.
type ProfileCardStatusCount struct {
	Status string
	Count  int64
}

// ProfileCardTriggerCount is one (trigger_kind, count) row from a GROUP BY
// trigger_kind aggregate over project_space_profile_jobs.
type ProfileCardTriggerCount struct {
	TriggerKind string
	Count       int64
}

// ToolCallStatRow is one tool's aggregated call stats from agent_steps.
type ToolCallStatRow struct {
	ToolName  string
	CallCount int64
	AvgDurMs  float64
	ErrCount  int64
}

// AgentStepToolRow is one (session_id, tool_name) pair, used to reconstruct
// per-session tool call sequences.
type AgentStepToolRow struct {
	SessionID string
	ToolName  string
}

// TimeStatusRow is a (created_at, status) pair used by the Timeseries daily
// bucketing for jobs and routine runs.
type TimeStatusRow struct {
	CreatedAt time.Time
	Status    string
}

// AgentSessionTimeseriesRow is one agent_sessions row projected for
// Timeseries bucketing.
type AgentSessionTimeseriesRow struct {
	CreatedAt             time.Time
	Status                string
	TotalPromptTokens     int
	TotalCompletionTokens int
}

// CreatedAtRow carries just a created_at timestamp, used by the
// Timeseries generation-runs bucket.
type CreatedAtRow struct {
	CreatedAt time.Time
}

// Repository abstracts the persistence operations Service needs, decoupling
// observability aggregation logic from the concrete GORM/database driver.
// Every method takes ctx as its first parameter; Service methods already
// receive ctx throughout this domain, so it is always threaded through
// as-is (no context.Background() fallback needed here, unlike domains whose
// pre-seam methods lacked a ctx parameter).
type Repository interface {
	// Ping checks the underlying SQL connection is reachable (used by the
	// PostgreSQL service-status check).
	Ping(ctx context.Context) error

	// CountVisibleProjects counts distinct projects visible to userID.
	CountVisibleProjects(ctx context.Context, userID uuid.UUID) (int64, error)

	// ListVisibleJobs returns every job visible to userID (via its
	// project's scope), Project preloaded, newest first.
	ListVisibleJobs(ctx context.Context, userID uuid.UUID) ([]models.Job, error)

	// ListVisibleGenerationRuns returns every generation run visible to
	// userID (via its project's scope), Project and DiagramSet preloaded,
	// newest first.
	ListVisibleGenerationRuns(ctx context.Context, userID uuid.UUID) ([]models.GenerationRun, error)

	// CountVisibleArtifacts counts generation artifacts visible to userID
	// (via their project's scope).
	CountVisibleArtifacts(ctx context.Context, userID uuid.UUID) (int64, error)

	// CountArtifactsByRunIDs returns, for each id in runIDs, the number of
	// generation artifacts referencing it. IDs with zero artifacts are
	// simply absent from the returned map. Returns an empty map (no query)
	// when runIDs is empty.
	CountArtifactsByRunIDs(ctx context.Context, runIDs []uuid.UUID) (map[uuid.UUID]int64, error)

	// CountProfileCardJobsByStatus returns one row per distinct status
	// among project_space_profile_jobs visible to userID.
	CountProfileCardJobsByStatus(ctx context.Context, userID uuid.UUID) ([]ProfileCardStatusCount, error)

	// CountProfileCardJobsByTrigger returns one row per distinct
	// trigger_kind among project_space_profile_jobs visible to userID.
	CountProfileCardJobsByTrigger(ctx context.Context, userID uuid.UUID) ([]ProfileCardTriggerCount, error)

	// CountStaleProfileCardJobs counts pending/processing
	// project_space_profile_jobs visible to userID whose
	// COALESCE(last_heartbeat_at, started_at, updated_at) predates cutoff.
	CountStaleProfileCardJobs(ctx context.Context, userID uuid.UUID, cutoff time.Time) (int64, error)

	// ListProfileCardJobs returns a filtered, paginated page of
	// project_space_profile_jobs visible to userID (Project preloaded),
	// newest first.
	//
	// status, when non-empty, restricts to that exact status.
	// activeOnly restricts to pending/processing.
	// staleOnly additionally restricts to rows whose
	// COALESCE(last_heartbeat_at, updated_at, started_at, created_at)
	// predates cutoff (note the different COALESCE column order from
	// CountStaleProfileCardJobs — this mirrors the pre-seam code exactly).
	ListProfileCardJobs(ctx context.Context, userID uuid.UUID, limit, offset int, status string, staleOnly, activeOnly bool, cutoff time.Time) ([]models.ProjectSpaceProfileJob, error)

	// CountAgentSessions counts agent sessions visible to userID (via
	// project scope, LEFT JOIN so sessions with no project still count).
	CountAgentSessions(ctx context.Context, userID uuid.UUID) (int64, error)

	// CountAgentSessionsByStatus counts agent sessions visible to userID
	// with the given status.
	CountAgentSessionsByStatus(ctx context.Context, userID uuid.UUID, status string) (int64, error)

	// SumAgentSessionTokens sums total_prompt_tokens + total_completion_tokens
	// across agent sessions visible to userID.
	SumAgentSessionTokens(ctx context.Context, userID uuid.UUID) (int64, error)

	// ListAgentSessions returns every agent session visible to userID
	// (Project preloaded), newest first.
	ListAgentSessions(ctx context.Context, userID uuid.UUID) ([]models.AgentSession, error)

	// AgentToolCallStats aggregates agent_steps (step_type=act, non-empty
	// tool_name) visible to userID by tool_name: call count, average
	// duration, and failure count, ordered by call count descending.
	AgentToolCallStats(ctx context.Context, userID uuid.UUID) ([]ToolCallStatRow, error)

	// AgentStepToolSequences returns (session_id, tool_name) pairs for
	// agent_steps (step_type=act, non-empty tool_name) visible to userID,
	// ordered by session_id then step_number.
	AgentStepToolSequences(ctx context.Context, userID uuid.UUID) ([]AgentStepToolRow, error)

	// ListAgentSessionsSince returns (created_at, status, prompt tokens,
	// completion tokens) for every agent session created at/after since.
	ListAgentSessionsSince(ctx context.Context, userID uuid.UUID, since time.Time) ([]AgentSessionTimeseriesRow, error)

	// ListJobsSince returns (created_at, status) for every job created
	// at/after since.
	ListJobsSince(ctx context.Context, userID uuid.UUID, since time.Time) ([]TimeStatusRow, error)

	// ListRoutineRunsSince returns (created_at, status) for every routine
	// run created at/after since.
	ListRoutineRunsSince(ctx context.Context, userID uuid.UUID, since time.Time) ([]TimeStatusRow, error)

	// ListGenerationRunsSince returns created_at for every generation run
	// created at/after since.
	ListGenerationRunsSince(ctx context.Context, userID uuid.UUID, since time.Time) ([]CreatedAtRow, error)
}
