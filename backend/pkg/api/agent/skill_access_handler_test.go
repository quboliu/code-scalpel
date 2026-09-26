package agent

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"sort"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	coreagent "github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

func TestSkillHTTPAccessIsActorScoped(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db := newSkillAccessHandlerDB(t)
	store := coreagent.NewSessionStore(db)
	owner, actor := uuid.New(), uuid.New()
	seedHTTPTestSkill(t, db, "public-draw", models.SkillTargetDraw, "mermaid", models.SkillVisibilityPublic, owner)
	seedHTTPTestSkill(t, db, "owner-private", models.SkillTargetDraw, "mermaid", models.SkillVisibilityPrivate, owner)
	seedHTTPTestSkill(t, db, "actor-private", models.SkillTargetDraw, "mermaid", models.SkillVisibilityPrivate, actor)

	router := newSkillAccessRouter(t, store, actor)

	assertSkillList(t, router, "/api/v1/agent/skills", []string{"actor-private", "public-draw"})
	assertSkillList(t, router, "/api/v1/agent/skills?scope=all", []string{"actor-private", "public-draw"})
	assertSkillList(t, router, "/api/v1/agent/skills?target_type=draw&engine=mermaid&scope=all", []string{"actor-private", "public-draw"})

	privateDetail := httptest.NewRequest(http.MethodGet, "/api/v1/agent/skills/owner-private", nil)
	privateDetailResp := httptest.NewRecorder()
	router.ServeHTTP(privateDetailResp, privateDetail)
	if privateDetailResp.Code != http.StatusNotFound {
		t.Fatalf("private detail status = %d, want 404", privateDetailResp.Code)
	}

	publicDetail := httptest.NewRequest(http.MethodGet, "/api/v1/agent/skills/public-draw", nil)
	publicDetailResp := httptest.NewRecorder()
	router.ServeHTTP(publicDetailResp, publicDetail)
	if publicDetailResp.Code != http.StatusOK {
		t.Fatalf("public detail status = %d, want 200", publicDetailResp.Code)
	}

	projectID := uuid.New()
	assertDeniedRunCreatesNoSession(t, db, router, "/api/v1/projects/"+projectID.String()+"/agent/run", `{"skill":"owner-private"}`)
	assertDeniedRunCreatesNoSession(t, db, router, "/api/v1/projects/"+projectID.String()+"/agent/analyze", `{"strategy":"owner-private"}`)
	assertPublicSkillRuns(t, db, router, "/api/v1/projects/"+projectID.String()+"/agent/run", `{"skill":"public-draw"}`)

	strategyReq := httptest.NewRequest(http.MethodGet, "/api/v1/agent/strategies/owner-private", nil)
	strategyResp := httptest.NewRecorder()
	router.ServeHTTP(strategyResp, strategyReq)
	if strategyResp.Code != http.StatusNotFound {
		t.Fatalf("private strategy status = %d, want 404", strategyResp.Code)
	}
}

func assertPublicSkillRuns(t *testing.T, db *gorm.DB, router http.Handler, path, body string) {
	t.Helper()
	request := httptest.NewRequest(http.MethodPost, path, bytes.NewBufferString(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	if response.Code != http.StatusAccepted {
		t.Fatalf("public run status = %d, want 202", response.Code)
	}
	var count int64
	if err := db.Table("agent_sessions").Count(&count).Error; err != nil {
		t.Fatalf("count sessions: %v", err)
	}
	if count != 1 {
		t.Fatalf("public run created %d sessions, want 1", count)
	}
}

func TestCancelSessionReturnsPersistedTerminalStatus(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db := newSkillAccessHandlerDB(t)
	store := coreagent.NewSessionStore(db)
	actor := uuid.New()
	session := models.AgentSession{UserID: actor, TaskType: "card", Status: models.AgentStatusSuccess}
	if err := db.Create(&session).Error; err != nil {
		t.Fatalf("seed successful session: %v", err)
	}

	router := newSkillAccessRouter(t, store, actor)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/agent/sessions/"+session.ID.String()+"/cancel", nil)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("cancel status = %d, want 200", response.Code)
	}
	var payload struct {
		Status string `json:"status"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode cancel response: %v", err)
	}
	if payload.Status != string(models.AgentStatusSuccess) {
		t.Fatalf("cancel response status = %q, want %q", payload.Status, models.AgentStatusSuccess)
	}
}

func assertDeniedRunCreatesNoSession(t *testing.T, db *gorm.DB, router http.Handler, path, body string) {
	t.Helper()
	request := httptest.NewRequest(http.MethodPost, path, bytes.NewBufferString(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	if response.Code != http.StatusNotFound {
		t.Fatalf("%s status = %d, want 404", path, response.Code)
	}
	var count int64
	if err := db.Table("agent_sessions").Count(&count).Error; err != nil {
		t.Fatalf("count sessions: %v", err)
	}
	if count != 0 {
		t.Fatalf("%s created %d sessions for denied skill, want 0", path, count)
	}
}

func assertSkillList(t *testing.T, router http.Handler, path string, want []string) {
	t.Helper()
	request := httptest.NewRequest(http.MethodGet, path, nil)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("%s status = %d, want 200", path, response.Code)
	}
	var payload struct {
		Skills []struct {
			Slug string `json:"slug"`
		} `json:"skills"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode %s: %v", path, err)
	}
	got := make([]string, 0, len(payload.Skills))
	for _, skill := range payload.Skills {
		if skill.Slug == "public-draw" || skill.Slug == "owner-private" || skill.Slug == "actor-private" {
			got = append(got, skill.Slug)
		}
	}
	sort.Strings(got)
	sort.Strings(want)
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%s skills = %v, want %v", path, got, want)
	}
}

func newSkillAccessRouter(t *testing.T, store *coreagent.SessionStore, actor uuid.UUID) *gin.Engine {
	t.Helper()
	registry := coreagent.NewProviderRegistry()
	if err := registry.Register(coreagent.ProviderEntry{Name: "test", Provider: skillAccessProvider{}, Model: "test", Priority: 1}); err != nil {
		t.Fatalf("register provider: %v", err)
	}
	engine := coreagent.NewEngineWithRegistry(registry, nil, store, config.AgentConfig{MaxTimeout: time.Second})
	router := gin.New()
	NewHandler(engine).RegisterRoutes(router.Group("/api/v1"), func(c *gin.Context) {
		c.Set(middleware.ContextKeyUserID, actor)
		c.Next()
	})
	return router
}

type skillAccessProvider struct{}

func (skillAccessProvider) Name() string    { return "test" }
func (skillAccessProvider) Available() bool { return true }
func (skillAccessProvider) Complete(context.Context, coreagent.CompletionRequest) (*coreagent.CompletionResult, error) {
	return &coreagent.CompletionResult{Content: "test"}, nil
}
func (skillAccessProvider) ChatComplete(context.Context, coreagent.ChatCompletionRequest) (*coreagent.ChatCompletionResult, error) {
	return &coreagent.ChatCompletionResult{
		Content:    []coreagent.ContentBlock{{Type: "text", Text: "test"}},
		StopReason: coreagent.StopReasonEndTurn,
	}, nil
}
func (skillAccessProvider) SupportsToolUse() bool { return true }

func seedHTTPTestSkill(t *testing.T, db *gorm.DB, slug, targetType, engine, visibility string, owner uuid.UUID) {
	t.Helper()
	configJSON := "{}"
	if engine != "" {
		configJSON = `{"engine":"` + engine + `"}`
	}
	skill := models.Skill{
		Slug: slug, Name: slug, Namespace: models.SkillNamespaceCode,
		Category: models.SkillCategoryAnalysis, TargetType: targetType,
		ExecutionMode: models.SkillModeStrategy, AllowedTools: `[]`, Steps: `[]`,
		Config: configJSON, OutputFormat: models.SkillOutputReport,
		Visibility: visibility, OwnerID: owner, Status: models.SkillStatusActive,
	}
	if err := db.Create(&skill).Error; err != nil {
		t.Fatalf("seed skill %s: %v", slug, err)
	}
}

func newSkillAccessHandlerDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	for _, ddl := range []string{
		`CREATE TABLE skills (id text primary key, slug text not null unique, name text not null, description text, namespace text, category text, target_type text, execution_mode text, allowed_tools text, steps text, prompt text, config text, output_format text, diagram_set_id text, diagram_set_version_id text, model_provider text, model_name text, visibility text, owner_id text, forked_from_id text, project_id text, status text, icon text, color text, created_at datetime, updated_at datetime)`,
		`CREATE TABLE agent_sessions (id text primary key, project_id text, user_id text not null, task_type text, strategy text, input text, status text, result text, error_msg text, step_count integer, total_duration_ms integer, total_tool_calls integer, total_tool_errors integer, total_prompt_tokens integer, total_completion_tokens integer, parent_session_id text, relay_chain_id text, relay_sequence integer, progress_summary text, skill_id text, artifact_id text, output_format text, source_job_id text, output_language text, created_at datetime, completed_at datetime, updated_at datetime)`,
	} {
		if err := db.Exec(ddl).Error; err != nil {
			t.Fatalf("create schema: %v", err)
		}
	}
	db.Callback().Create().Before("gorm:create").Register("skill_access_test_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			field := tx.Statement.ReflectValue.FieldByName("ID")
			if field.IsValid() && field.Type() == reflect.TypeOf(uuid.UUID{}) && field.Interface().(uuid.UUID) == uuid.Nil {
				field.Set(reflect.ValueOf(uuid.New()))
			}
		}
	})
	return db
}
