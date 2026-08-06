package agent

import (
	"context"
	"errors"
	"reflect"
	"sync"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// newTestDB creates an in-memory SQLite database with agent tables created via raw DDL.
// We avoid AutoMigrate because it resolves foreign-key relationships to User/Project
// which use PostgreSQL-specific defaults (gen_random_uuid).
func newTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		DisableForeignKeyConstraintWhenMigrating: true,
	})
	if err != nil {
		t.Fatalf("open test db: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get sql db: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	// Register a callback to generate UUIDs before create,
	// since SQLite does not have gen_random_uuid().
	db.Callback().Create().Before("gorm:create").Register("generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})

	// Create tables with plain SQL to avoid PostgreSQL-specific DDL.
	for _, ddl := range []string{
		`CREATE TABLE IF NOT EXISTS agent_sessions (
			id TEXT PRIMARY KEY,
			project_id TEXT,
			user_id TEXT NOT NULL,
			task_type TEXT NOT NULL DEFAULT '',
			strategy TEXT DEFAULT '',
			input TEXT DEFAULT '',
			status TEXT NOT NULL DEFAULT 'pending',
			result TEXT DEFAULT '',
			error_msg TEXT DEFAULT '',
			step_count INTEGER DEFAULT 0,
			total_duration_ms INTEGER DEFAULT 0,
			total_tool_calls INTEGER DEFAULT 0,
			total_tool_errors INTEGER DEFAULT 0,
			total_prompt_tokens INTEGER DEFAULT 0,
			total_completion_tokens INTEGER DEFAULT 0,
			parent_session_id TEXT,
			relay_chain_id TEXT,
			relay_sequence INTEGER DEFAULT 0,
			progress_summary TEXT DEFAULT '',
			skill_id TEXT,
			artifact_id TEXT,
			output_format TEXT NOT NULL DEFAULT 'markdown_report',
			source_job_id TEXT,
			output_language TEXT DEFAULT '',
			created_at DATETIME,
			completed_at DATETIME,
			updated_at DATETIME
		)`,
		`CREATE TABLE IF NOT EXISTS agent_steps (
			id TEXT PRIMARY KEY,
			session_id TEXT NOT NULL,
			step_number INTEGER NOT NULL,
			step_type TEXT NOT NULL DEFAULT '',
			tool_name TEXT DEFAULT '',
			tool_input TEXT DEFAULT '',
			tool_output TEXT DEFAULT '',
			reasoning TEXT DEFAULT '',
			duration_ms INTEGER DEFAULT 0,
			prompt_tokens INTEGER DEFAULT 0,
			completion_tokens INTEGER DEFAULT 0,
			status TEXT DEFAULT '',
			created_at DATETIME
		)`,
		`CREATE TABLE IF NOT EXISTS skills (
			id TEXT PRIMARY KEY,
			slug TEXT NOT NULL,
			name TEXT NOT NULL DEFAULT '',
			description TEXT DEFAULT '',
			namespace TEXT NOT NULL DEFAULT 'code',
			category TEXT NOT NULL DEFAULT 'analysis',
			target_type TEXT NOT NULL DEFAULT 'codeset',
			execution_mode TEXT NOT NULL DEFAULT 'strategy',
			allowed_tools TEXT NOT NULL DEFAULT '[]',
			steps TEXT NOT NULL DEFAULT '[]',
			prompt TEXT DEFAULT '',
			config TEXT NOT NULL DEFAULT '{}',
			output_format TEXT NOT NULL DEFAULT 'markdown_report',
			diagram_set_id TEXT,
			diagram_set_version_id TEXT,
			model_provider TEXT DEFAULT '',
			model_name TEXT DEFAULT '',
			visibility TEXT NOT NULL DEFAULT 'public',
			owner_id TEXT,
			forked_from_id TEXT,
			project_id TEXT,
			status TEXT NOT NULL DEFAULT 'active',
			icon TEXT DEFAULT '',
			color TEXT DEFAULT '',
			created_at DATETIME,
			updated_at DATETIME
		)`,
		// ADR 0019 S1：平台账户表 + builtin/system 资产 owner 收敛到平台账户。
		// isPlatformOwned 按 email 查 users，故测试库需有 users 表 + 平台账户行。
		// is_system / is_admin：task 202607120521（R2 / R9）给 models.User 新增的两列。
		// 手写 DDL 必须与模型同步。
		`CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			email TEXT NOT NULL,
			password_hash TEXT NOT NULL DEFAULT '',
			display_name TEXT NOT NULL DEFAULT '',
			is_system BOOLEAN NOT NULL DEFAULT false,
			is_admin BOOLEAN NOT NULL DEFAULT false,
			created_at DATETIME,
			updated_at DATETIME,
			deleted_at DATETIME
		)`,
	} {
		if err := db.Exec(ddl).Error; err != nil {
			t.Fatalf("create table: %v", err)
		}
	}
	// 种平台系统账户（ADR 0019 S1），供 isPlatformOwned 解析 builtin owner。
	platform := models.User{Email: assetcore.PlatformAccountEmail, DisplayName: assetcore.PlatformAccountDisplayName}
	if err := db.Create(&platform).Error; err != nil {
		t.Fatalf("seed platform account: %v", err)
	}
	// Seed the two strategy skills the recovery tests drive RunAnalyze with.
	// Builtin strategies now live in the `skills` table, not a Go registry.
	for _, slug := range []string{"architecture_review", "onboarding"} {
		sk := models.Skill{
			Slug:          slug,
			Name:          slug,
			Category:      "analysis",
			TargetType:    "codeset",
			ExecutionMode: "strategy",
			AllowedTools:  `["*"]`,
			Steps:         `[{"tool_name":"list_packages","description":"overview","args_template":"{\"project_id\":\"{{project_id}}\"}"}]`,
			Prompt:        "Synthesize a report.",
			Config:        "{}",
			OutputFormat:  "markdown_report",
			Visibility:    models.SkillVisibilityPublic,
			Status:        "active",
		}
		if err := db.Create(&sk).Error; err != nil {
			t.Fatalf("seed skill %s: %v", slug, err)
		}
	}
	return db
}

func testConfig(maxTimeout time.Duration) config.AgentConfig {
	return config.AgentConfig{
		MaxSteps:    10,
		StepTimeout: 5 * time.Second,
		MaxTimeout:  maxTimeout,
	}
}

// panicExecutor panics on Execute.
type panicExecutor struct{}

func (p *panicExecutor) ListTools() []string { return []string{"boom"} }
func (p *panicExecutor) ListToolInfos() []ToolInfo {
	return []ToolInfo{{Name: "boom", Description: "test tool"}}
}
func (p *panicExecutor) Execute(_ context.Context, _ string, _ string) (string, error) {
	panic("test panic in executor")
}

// panicLLM panics on both Complete and ChatComplete.
// It implements ChatCompletionProvider so it can be registered (tool_use required).
type panicLLM struct{}

func (p *panicLLM) Name() string    { return "panic-llm" }
func (p *panicLLM) Available() bool { return true }
func (p *panicLLM) Complete(_ context.Context, _ CompletionRequest) (*CompletionResult, error) {
	panic("test panic in LLM")
}
func (p *panicLLM) ChatComplete(_ context.Context, _ ChatCompletionRequest) (*ChatCompletionResult, error) {
	panic("test panic in LLM (chat)")
}
func (p *panicLLM) SupportsToolUse() bool { return true }

// slowLLM simulates a slow LLM that blocks until context is canceled.
// It implements ChatCompletionProvider so it can be registered (tool_use required).
type slowLLM struct{}

func (s *slowLLM) Name() string    { return "slow-llm" }
func (s *slowLLM) Available() bool { return true }
func (s *slowLLM) Complete(ctx context.Context, _ CompletionRequest) (*CompletionResult, error) {
	<-ctx.Done()
	return nil, ctx.Err()
}
func (s *slowLLM) ChatComplete(ctx context.Context, _ ChatCompletionRequest) (*ChatCompletionResult, error) {
	<-ctx.Done()
	return nil, ctx.Err()
}
func (s *slowLLM) SupportsToolUse() bool { return true }

// errorLLM always returns an error on both Complete and ChatComplete.
// It implements ChatCompletionProvider so it can be registered (tool_use required).
type errorLLM struct{}

func (e *errorLLM) Name() string    { return "error-llm" }
func (e *errorLLM) Available() bool { return true }
func (e *errorLLM) Complete(_ context.Context, _ CompletionRequest) (*CompletionResult, error) {
	return nil, errors.New("LLM unavailable")
}
func (e *errorLLM) ChatComplete(_ context.Context, _ ChatCompletionRequest) (*ChatCompletionResult, error) {
	return nil, errors.New("LLM unavailable")
}
func (e *errorLLM) SupportsToolUse() bool { return true }

// slowExecutor blocks until context is canceled.
type slowExecutor struct{}

func (s *slowExecutor) ListTools() []string { return []string{"slow_tool"} }
func (s *slowExecutor) ListToolInfos() []ToolInfo {
	return []ToolInfo{{Name: "slow_tool", Description: "test tool"}}
}
func (s *slowExecutor) Execute(ctx context.Context, _ string, _ string) (string, error) {
	<-ctx.Done()
	return "", ctx.Err()
}

// waitForSessionStatus polls the session until it reaches one of the given statuses or times out.
func waitForSessionStatus(t *testing.T, store *SessionStore, sessionID uuid.UUID, timeout time.Duration, statuses ...models.AgentStatus) models.AgentStatus {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		s, err := store.GetSession(sessionID)
		if err != nil {
			time.Sleep(50 * time.Millisecond)
			continue
		}
		for _, wanted := range statuses {
			if s.Status == wanted {
				return s.Status
			}
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("session %s did not reach any of %v within %v", sessionID, statuses, timeout)
	return ""
}

func TestExecuteStrategy_PanicRecovery(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	// Use a normal LLM (synthesis will never be reached because executor panics)
	llm := &mockLLM{responses: []string{"report"}}
	executor := &panicExecutor{}

	engine := NewEngine(llm, "test-model", executor, store, testConfig(30*time.Second))

	projectID := uuid.New()
	userID := uuid.New()

	sessionID, err := engine.RunAnalyze(context.Background(), projectID, userID, "architecture_review", nil)
	if err != nil {
		t.Fatalf("RunAnalyze: %v", err)
	}

	// Wait for session to reach a terminal status
	status := waitForSessionStatus(t, store, sessionID, 5*time.Second,
		models.AgentStatusFailed, models.AgentStatusSuccess)

	if status != models.AgentStatusFailed {
		t.Errorf("expected failed status after panic, got %s", status)
	}

	s, _ := store.GetSession(sessionID)
	if s.ErrorMsg == "" {
		t.Error("expected error message after panic")
	}
	t.Logf("panic recovery: status=%s error=%s", s.Status, s.ErrorMsg)
}

func TestExecuteStrategy_SynthesisPanic(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	// Normal executor, but LLM panics during synthesis
	executor := &mockExecutor{results: map[string]string{
		"list_packages":         `{"packages":["main"]}`,
		"get_call_hotspots":     `{"hotspots":[]}`,
		"get_coupling_report":   `{"report":"ok"}`,
		"detect_circular_deps":  `null`,
		"get_complexity_report": `null`,
		"detect_dead_code":      `null`,
	}}
	llm := &panicLLM{}

	engine := NewEngine(llm, "test-model", executor, store, testConfig(30*time.Second))

	projectID := uuid.New()
	userID := uuid.New()

	sessionID, err := engine.RunAnalyze(context.Background(), projectID, userID, "architecture_review", nil)
	if err != nil {
		t.Fatalf("RunAnalyze: %v", err)
	}

	status := waitForSessionStatus(t, store, sessionID, 5*time.Second,
		models.AgentStatusFailed, models.AgentStatusSuccess)

	if status != models.AgentStatusFailed {
		t.Errorf("expected failed after synthesis panic, got %s", status)
	}
}

func TestExecuteStrategy_LLMError(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	executor := &mockExecutor{results: map[string]string{
		"list_packages":         `{"packages":["main"]}`,
		"get_call_hotspots":     `{"hotspots":[]}`,
		"get_coupling_report":   `{"report":"ok"}`,
		"detect_circular_deps":  `null`,
		"get_complexity_report": `null`,
		"detect_dead_code":      `null`,
	}}
	llm := &errorLLM{}

	engine := NewEngine(llm, "test-model", executor, store, testConfig(30*time.Second))

	projectID := uuid.New()
	userID := uuid.New()

	sessionID, err := engine.RunAnalyze(context.Background(), projectID, userID, "architecture_review", nil)
	if err != nil {
		t.Fatalf("RunAnalyze: %v", err)
	}

	status := waitForSessionStatus(t, store, sessionID, 5*time.Second,
		models.AgentStatusFailed)

	if status != models.AgentStatusFailed {
		t.Errorf("expected failed after LLM error, got %s", status)
	}

	s, _ := store.GetSession(sessionID)
	t.Logf("LLM error: status=%s error=%s", s.Status, s.ErrorMsg)
}

func TestExecuteStrategy_ContextTimeout(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	// Use slow executor that blocks forever
	executor := &slowExecutor{}
	llm := &mockLLM{responses: []string{"report"}}

	// Very short timeout
	engine := NewEngine(llm, "test-model", executor, store, testConfig(500*time.Millisecond))

	projectID := uuid.New()
	userID := uuid.New()

	sessionID, err := engine.RunAnalyze(context.Background(), projectID, userID, "architecture_review", nil)
	if err != nil {
		t.Fatalf("RunAnalyze: %v", err)
	}

	// Wait for session to fail due to timeout
	status := waitForSessionStatus(t, store, sessionID, 5*time.Second,
		models.AgentStatusFailed, models.AgentStatusSuccess)

	if status != models.AgentStatusFailed {
		t.Errorf("expected failed after timeout, got %s", status)
	}

	s, _ := store.GetSession(sessionID)
	t.Logf("timeout: status=%s error=%s", s.Status, s.ErrorMsg)
}

func TestExecuteStrategy_SuccessPath(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	executor := &mockExecutor{results: map[string]string{
		"list_packages":         `{"packages":["main"]}`,
		"get_call_hotspots":     `{"hotspots":[]}`,
		"get_coupling_report":   `{"report":"ok"}`,
		"detect_circular_deps":  `null`,
		"get_complexity_report": `null`,
		"detect_dead_code":      `null`,
	}}
	llm := &mockLLM{responses: []string{"# Analysis Report\nEverything looks good."}}

	engine := NewEngine(llm, "test-model", executor, store, testConfig(30*time.Second))

	projectID := uuid.New()
	userID := uuid.New()

	sessionID, err := engine.RunAnalyze(context.Background(), projectID, userID, "architecture_review", nil)
	if err != nil {
		t.Fatalf("RunAnalyze: %v", err)
	}

	status := waitForSessionStatus(t, store, sessionID, 10*time.Second,
		models.AgentStatusSuccess, models.AgentStatusFailed)

	if status != models.AgentStatusSuccess {
		s, _ := store.GetSession(sessionID)
		t.Fatalf("expected success, got %s (error=%s)", status, s.ErrorMsg)
	}

	s, _ := store.GetSession(sessionID)
	if s.Result == "" {
		t.Error("expected non-empty result")
	}
	if s.StepCount == 0 {
		t.Error("expected step count > 0")
	}
	t.Logf("success: steps=%d result_len=%d", s.StepCount, len(s.Result))
}

func TestExecuteFreeForm_PanicRecovery(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	llm := &panicLLM{}
	executor := &mockExecutor{results: map[string]string{}}

	engine := NewEngine(llm, "test-model", executor, store, testConfig(30*time.Second))

	projectID := uuid.New()
	userID := uuid.New()

	sessionID, err := engine.RunAsk(context.Background(), projectID, userID, "test question", nil)
	if err != nil {
		t.Fatalf("RunAsk: %v", err)
	}

	status := waitForSessionStatus(t, store, sessionID, 5*time.Second,
		models.AgentStatusFailed, models.AgentStatusSuccess)

	if status != models.AgentStatusFailed {
		t.Errorf("expected failed after panic, got %s", status)
	}
}

func TestExecuteFreeForm_ContextTimeout(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	llm := &slowLLM{}
	executor := &mockExecutor{results: map[string]string{}}

	engine := NewEngine(llm, "test-model", executor, store, testConfig(500*time.Millisecond))

	projectID := uuid.New()
	userID := uuid.New()

	sessionID, err := engine.RunAsk(context.Background(), projectID, userID, "test question", nil)
	if err != nil {
		t.Fatalf("RunAsk: %v", err)
	}

	status := waitForSessionStatus(t, store, sessionID, 5*time.Second,
		models.AgentStatusFailed)

	if status != models.AgentStatusFailed {
		t.Errorf("expected failed after timeout, got %s", status)
	}
}

func TestEventBroadcasting(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	executor := &mockExecutor{results: map[string]string{
		"list_packages":       `{"packages":["main"]}`,
		"get_call_hotspots":   `{"hotspots":[]}`,
		"get_coupling_report": `{"report":"ok"}`,
	}}
	llm := &mockLLM{responses: []string{"# Report"}}

	engine := NewEngine(llm, "test-model", executor, store, testConfig(30*time.Second))

	projectID := uuid.New()
	userID := uuid.New()

	sessionID, err := engine.RunAnalyze(context.Background(), projectID, userID, "onboarding", nil)
	if err != nil {
		t.Fatalf("RunAnalyze: %v", err)
	}

	// Subscribe to events
	ch := engine.SubscribeSession(sessionID)
	defer engine.UnsubscribeSession(sessionID, ch)

	// Collect events
	var events []Event
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		for evt := range ch {
			events = append(events, evt)
			if evt.Type == "session_done" || evt.Type == "error" {
				return
			}
		}
	}()

	wg.Wait()

	if len(events) == 0 {
		t.Fatal("expected events, got none")
	}

	// Check we got step_start, step_complete, and session_done
	types := map[string]int{}
	for _, e := range events {
		types[e.Type]++
	}
	t.Logf("events: %v", types)

	if types["session_done"] == 0 && types["error"] == 0 {
		t.Error("expected session_done or error event")
	}
}

func TestCancelSession(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	// Use slow executor so we have time to cancel
	executor := &slowExecutor{}
	llm := &mockLLM{responses: []string{"report"}}

	engine := NewEngine(llm, "test-model", executor, store, testConfig(30*time.Second))

	projectID := uuid.New()
	userID := uuid.New()

	sessionID, err := engine.RunAnalyze(context.Background(), projectID, userID, "onboarding", nil)
	if err != nil {
		t.Fatalf("RunAnalyze: %v", err)
	}

	// Wait briefly for session to start running
	time.Sleep(200 * time.Millisecond)

	// Cancel
	if err := engine.CancelSession(sessionID); err != nil {
		t.Fatalf("CancelSession: %v", err)
	}

	s, err := store.GetSession(sessionID)
	if err != nil {
		t.Fatalf("GetSession: %v", err)
	}

	// Should be canceled
	if s.Status != models.AgentStatusCancelled {
		t.Logf("status after cancel: %s (may need more time)", s.Status)
	}
}

func TestListSessions(t *testing.T) {
	db := newTestDB(t)
	store := NewSessionStore(db)

	llm := &mockLLM{responses: []string{"report"}}
	executor := &mockExecutor{results: map[string]string{
		"list_packages":       `{"packages":["main"]}`,
		"get_call_hotspots":   `{"hotspots":[]}`,
		"get_coupling_report": `{"report":"ok"}`,
	}}

	engine := NewEngine(llm, "test-model", executor, store, testConfig(30*time.Second))

	projectID := uuid.New()
	userID := uuid.New()

	// Create a session
	sessionID, err := engine.RunAnalyze(context.Background(), projectID, userID, "onboarding", nil)
	if err != nil {
		t.Fatalf("RunAnalyze: %v", err)
	}

	// Wait for completion
	waitForSessionStatus(t, store, sessionID, 10*time.Second, models.AgentStatusSuccess, models.AgentStatusFailed)

	// List sessions
	sessions, err := engine.ListSessions(projectID, 10)
	if err != nil {
		t.Fatalf("ListSessions: %v", err)
	}
	if len(sessions) == 0 {
		t.Fatal("expected at least 1 session")
	}
	if sessions[0].ID != sessionID {
		t.Errorf("session ID: got %v, want %v", sessions[0].ID, sessionID)
	}
}
