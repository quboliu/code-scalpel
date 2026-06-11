package profilecard

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type mockRunner struct {
	calls    int
	sessions []uuid.UUID
}

func (m *mockRunner) RunSkill(_ context.Context, _, _ uuid.UUID, _ *models.Skill, _ string, _ map[string]string) (uuid.UUID, error) {
	m.calls++
	id := uuid.New()
	m.sessions = append(m.sessions, id)
	return id, nil
}

func (m *mockRunner) CancelSession(uuid.UUID) error { return nil }

func setupProfileCardTest(t *testing.T) (*gorm.DB, models.User, models.Project, models.Job) {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	for _, stmt := range []string{
		`CREATE TABLE users (id text primary key, email text, password_hash text, display_name text, created_at datetime, updated_at datetime, deleted_at datetime)`,
		`CREATE TABLE projects (id text primary key, owner_id text, name text, description text, visibility text, source_type text, source_url text, language text, created_at datetime, updated_at datetime, deleted_at datetime)`,
		`CREATE TABLE jobs (id text primary key, project_id text, status text, job_type text, priority integer, language text, commit_hash text, analyzer_version text, progress integer, options text, error_message text, attempts integer, locked_at datetime, started_at datetime, completed_at datetime, created_at datetime, updated_at datetime)`,
		`CREATE TABLE skills (id text primary key, slug text, name text, description text, namespace text default 'code', category text, target_type text, execution_mode text, allowed_tools text, steps text, prompt text, config text, output_format text, diagram_set_id text, diagram_set_version_id text, model_provider text, model_name text, visibility text, owner_id text, forked_from_id text, project_id text, status text, icon text, color text, created_at datetime, updated_at datetime)`,
		`CREATE TABLE agent_sessions (id text primary key, project_id text, user_id text, task_type text, strategy text, input text, status text, result text, error_msg text, step_count integer, total_duration_ms integer, total_tool_calls integer, total_tool_errors integer, total_prompt_tokens integer, total_completion_tokens integer, parent_session_id text, relay_chain_id text, relay_sequence integer, progress_summary text, skill_id text, artifact_id text, output_format text, source_job_id text, output_language text, created_at datetime, completed_at datetime, updated_at datetime)`,
		`CREATE TABLE project_space_profile_groups (id text primary key, project_id text, profile_role text, zh_item_id text, en_item_id text, zh_revision_id text, en_revision_id text, latest_session_id text, latest_source_job_id text, latest_commit_hash text, status text, translation_status text, error_message text, generated_at datetime, created_at datetime, updated_at datetime)`,
		`CREATE TABLE project_space_profile_jobs (id text primary key, project_id text, source_job_id text, locale text, dedupe_key text, idempotency_key text, status text, session_id text, trigger_kind text, last_phase text, lease_owner text, lease_until datetime, attempts integer, last_error text, started_at datetime, completed_at datetime, last_heartbeat_at datetime, created_at datetime, updated_at datetime)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create schema: %v", err)
		}
	}
	user := models.User{ID: uuid.New(), Email: "demo@example.com", PasswordHash: "x", DisplayName: "Demo"}
	if err := db.Create(&user).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}
	project := models.Project{
		ID:         uuid.New(),
		OwnerID:    user.ID,
		Name:       "demo",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeZipUpload,
		Language:   "go",
	}
	if err := db.Create(&project).Error; err != nil {
		t.Fatalf("create project: %v", err)
	}
	completed := time.Now().UTC()
	job := models.Job{
		ID:          uuid.New(),
		ProjectID:   project.ID,
		Status:      models.JobStatusSuccess,
		Language:    "go",
		CommitHash:  "abc123",
		CompletedAt: &completed,
	}
	if err := db.Create(&job).Error; err != nil {
		t.Fatalf("create job: %v", err)
	}
	steps, _ := json.Marshal([]map[string]string{{"tool_name": "list_packages"}})
	skill := models.Skill{
		ID:            uuid.New(),
		Slug:          "project_profile_card",
		Name:          "Profile Card",
		Status:        models.SkillStatusActive,
		ExecutionMode: models.SkillModeStrategy,
		Steps:         string(steps),
		OutputFormat:  models.SkillOutputReport,
	}
	if err := db.Create(&skill).Error; err != nil {
		t.Fatalf("create skill: %v", err)
	}
	return db, user, project, job
}

func TestTriggerCreatesProfileJobsAndSkipsActiveDuplicate(t *testing.T) {
	db, user, project, _ := setupProfileCardTest(t)
	runner := &mockRunner{}
	svc := NewService(db, runner, time.Minute)

	resp, err := svc.Trigger(context.Background(), project.ID, user.ID, TriggerOptions{
		Force:       true,
		Manual:      true,
		TriggerKind: models.SpaceProfileTriggerManual,
		Languages:   []string{"zh", "en"},
	})
	if err != nil {
		t.Fatalf("trigger: %v", err)
	}
	if !resp.Triggered || runner.calls != 2 {
		t.Fatalf("expected two started sessions, triggered=%v calls=%d", resp.Triggered, runner.calls)
	}
	var count int64
	db.Model(&models.ProjectSpaceProfileJob{}).Where("status = ?", models.SpaceProfileJobProcessing).Count(&count)
	if count != 2 {
		t.Fatalf("expected 2 processing profile jobs, got %d", count)
	}

	resp, err = svc.Trigger(context.Background(), project.ID, user.ID, TriggerOptions{
		Force:       true,
		Manual:      true,
		TriggerKind: models.SpaceProfileTriggerManual,
		Languages:   []string{"zh", "en"},
	})
	if err != nil {
		t.Fatalf("second trigger: %v", err)
	}
	if resp.Triggered || runner.calls != 2 {
		t.Fatalf("expected duplicate trigger to skip active jobs, triggered=%v calls=%d", resp.Triggered, runner.calls)
	}
}

func TestRecoverStaleMarksProfileJobAndSessionFailed(t *testing.T) {
	db, _, project, sourceJob := setupProfileCardTest(t)
	runner := &mockRunner{}
	svc := NewService(db, runner, time.Minute)

	sessionID := uuid.New()
	old := time.Now().UTC().Add(-10 * time.Minute)
	session := models.AgentSession{
		ID:             sessionID,
		ProjectID:      &project.ID,
		UserID:         project.OwnerID,
		TaskType:       "card",
		Strategy:       "project_profile_card",
		Status:         models.AgentStatusRunning,
		SourceJobID:    &sourceJob.ID,
		OutputLanguage: "zh",
		CreatedAt:      old,
		UpdatedAt:      old,
	}
	if err := db.Create(&session).Error; err != nil {
		t.Fatalf("create session: %v", err)
	}
	profileJob := models.ProjectSpaceProfileJob{
		ID:              uuid.New(),
		ProjectID:       project.ID,
		SourceJobID:     sourceJob.ID,
		Locale:          "zh",
		DedupeKey:       profileDedupeKey(project.ID, sourceJob.ID, "zh"),
		IdempotencyKey:  profileDedupeKey(project.ID, sourceJob.ID, "zh") + ":1",
		Status:          models.SpaceProfileJobProcessing,
		SessionID:       &sessionID,
		TriggerKind:     models.SpaceProfileTriggerAuto,
		LastPhase:       models.SpaceProfilePhaseSynthesizing,
		Attempts:        1,
		StartedAt:       &old,
		LastHeartbeatAt: &old,
		CreatedAt:       old,
		UpdatedAt:       old,
	}
	if err := db.Create(&profileJob).Error; err != nil {
		t.Fatalf("create profile job: %v", err)
	}

	if err := svc.RecoverStale(context.Background()); err != nil {
		t.Fatalf("recover stale: %v", err)
	}
	var refreshed models.ProjectSpaceProfileJob
	if err := db.First(&refreshed, "id = ?", profileJob.ID).Error; err != nil {
		t.Fatalf("load profile job: %v", err)
	}
	if refreshed.Status != models.SpaceProfileJobFailed || refreshed.LastPhase != models.SpaceProfilePhaseFailed {
		t.Fatalf("expected failed profile job, got status=%s phase=%s", refreshed.Status, refreshed.LastPhase)
	}
	var refreshedSession models.AgentSession
	if err := db.First(&refreshedSession, "id = ?", sessionID).Error; err != nil {
		t.Fatalf("load session: %v", err)
	}
	if refreshedSession.Status != models.AgentStatusFailed {
		t.Fatalf("expected failed session, got %s", refreshedSession.Status)
	}
}

func TestRecoverStaleExcludesActiveSession(t *testing.T) {
	db, _, project, sourceJob := setupProfileCardTest(t)
	runner := &mockRunner{}
	svc := NewService(db, runner, 6*time.Minute)

	sessionID := uuid.New()
	old := time.Now().UTC().Add(-10 * time.Minute)
	session := models.AgentSession{
		ID:             sessionID,
		ProjectID:      &project.ID,
		UserID:         project.OwnerID,
		TaskType:       "card",
		Strategy:       "project_profile_card",
		Status:         models.AgentStatusRunning,
		SourceJobID:    &sourceJob.ID,
		OutputLanguage: "zh",
		CreatedAt:      old,
		UpdatedAt:      old,
	}
	if err := db.Create(&session).Error; err != nil {
		t.Fatalf("create session: %v", err)
	}

	recent := time.Now().UTC()
	profileJob := models.ProjectSpaceProfileJob{
		ID:              uuid.New(),
		ProjectID:       project.ID,
		SourceJobID:     sourceJob.ID,
		Locale:          "zh",
		DedupeKey:       profileDedupeKey(project.ID, sourceJob.ID, "zh"),
		IdempotencyKey:  profileDedupeKey(project.ID, sourceJob.ID, "zh") + ":1",
		Status:          models.SpaceProfileJobProcessing,
		SessionID:       &sessionID,
		TriggerKind:     models.SpaceProfileTriggerAuto,
		LastPhase:       models.SpaceProfilePhaseSynthesizing,
		Attempts:        1,
		StartedAt:       &old,
		LastHeartbeatAt: &recent,
		CreatedAt:       old,
		UpdatedAt:       old,
	}
	if err := db.Create(&profileJob).Error; err != nil {
		t.Fatalf("create profile job: %v", err)
	}

	if err := svc.RecoverStale(context.Background()); err != nil {
		t.Fatalf("recover stale: %v", err)
	}

	// Verify that because the profile job is active (recent heartbeat), the job itself is not failed
	var refreshed models.ProjectSpaceProfileJob
	if err := db.First(&refreshed, "id = ?", profileJob.ID).Error; err != nil {
		t.Fatalf("load profile job: %v", err)
	}
	if refreshed.Status != models.SpaceProfileJobProcessing {
		t.Fatalf("expected processing profile job, got status=%s", refreshed.Status)
	}

	// Verify that the session is NOT failed because the profile job is active
	var refreshedSession models.AgentSession
	if err := db.First(&refreshedSession, "id = ?", sessionID).Error; err != nil {
		t.Fatalf("load session: %v", err)
	}
	if refreshedSession.Status != models.AgentStatusRunning {
		t.Fatalf("expected running session, got %s", refreshedSession.Status)
	}
}
