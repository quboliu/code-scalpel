package graph

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// 方案二：RebuildProjectLayout 不再进程内计算布局，而是入队一个 layout_rebuild job，
// 由持有 layoutPrecomputer 的 worker 执行。以下用例断言「入队行为」而非「调用 precomputer」。

func TestRebuildProjectLayoutRequiresOwner(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	otherID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess,
		time.Date(2026, 6, 12, 1, 2, 3, 456789000, time.UTC))

	svc := NewService(NewGormRepository(db), config.GraphConfig{})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(otherID))

	req := httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+projectID.String()+"/graph/layout/rebuild", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
	if got := countLayoutRebuildJobs(t, db, projectID); got != 0 {
		t.Fatalf("non-owner enqueued %d layout_rebuild job(s), want 0", got)
	}
}

func TestRebuildProjectLayoutEnqueuesJob(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	completedAt := time.Date(2026, 6, 12, 3, 4, 5, 6000, time.UTC)
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess, completedAt)

	svc := NewService(NewGormRepository(db), config.GraphConfig{})

	status, err := svc.RebuildProjectLayout(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("rebuild returned error: %v", err)
	}
	if status != LayoutRebuildStarted {
		t.Fatalf("status = %q, want %q", status, LayoutRebuildStarted)
	}

	jobs := loadLayoutRebuildJobs(t, db, projectID)
	if len(jobs) != 1 {
		t.Fatalf("enqueued %d layout_rebuild job(s), want 1", len(jobs))
	}
	job := jobs[0]
	if job.Status != models.JobStatusPending {
		t.Fatalf("job status = %q, want %q", job.Status, models.JobStatusPending)
	}
	if job.Language != models.LayoutRebuildWorkerLanguage {
		t.Fatalf("job language = %q, want %q", job.Language, models.LayoutRebuildWorkerLanguage)
	}
	var opts models.LayoutRebuildOptions
	if err := json.Unmarshal([]byte(job.Options), &opts); err != nil {
		t.Fatalf("unmarshal options %q: %v", job.Options, err)
	}
	wantVersion := completedAt.UTC().Format(time.RFC3339Nano)
	if opts.AnalysisVersion != wantVersion {
		t.Fatalf("options.analysis_version = %q, want %q", opts.AnalysisVersion, wantVersion)
	}
}

func TestRebuildProjectLayoutUsesLatestSuccessfulCodeAnalysisVersion(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	older := time.Date(2026, 6, 12, 1, 0, 0, 123000000, time.FixedZone("SGT", 8*60*60))
	latest := time.Date(2026, 6, 12, 2, 0, 0, 987654321, time.UTC)
	failedLater := latest.Add(time.Hour)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess, older)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess, latest)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusFailed, failedLater)

	svc := NewService(NewGormRepository(db), config.GraphConfig{})

	status, err := svc.RebuildProjectLayout(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("rebuild returned error: %v", err)
	}
	if status != LayoutRebuildStarted {
		t.Fatalf("status = %q, want %q", status, LayoutRebuildStarted)
	}

	jobs := loadLayoutRebuildJobs(t, db, projectID)
	if len(jobs) != 1 {
		t.Fatalf("enqueued %d layout_rebuild job(s), want 1", len(jobs))
	}
	var opts models.LayoutRebuildOptions
	if err := json.Unmarshal([]byte(jobs[0].Options), &opts); err != nil {
		t.Fatalf("unmarshal options: %v", err)
	}
	wantVersion := latest.UTC().Format(time.RFC3339Nano)
	if opts.AnalysisVersion != wantVersion {
		t.Fatalf("options.analysis_version = %q, want %q", opts.AnalysisVersion, wantVersion)
	}
}

func TestRebuildProjectLayoutReturnsAlreadyRunning(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess,
		time.Date(2026, 6, 12, 1, 2, 3, 456789000, time.UTC))
	// 已有一个 pending 的 layout_rebuild job → in-flight，应拒绝再入队。
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeLayoutRebuild, models.JobStatusPending, time.Time{})

	svc := NewService(NewGormRepository(db), config.GraphConfig{})

	status, err := svc.RebuildProjectLayout(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("rebuild returned error: %v", err)
	}
	if status != LayoutRebuildAlreadyRunning {
		t.Fatalf("status = %q, want %q", status, LayoutRebuildAlreadyRunning)
	}
	if got := countLayoutRebuildJobs(t, db, projectID); got != 1 {
		t.Fatalf("layout_rebuild job count = %d, want 1 (no duplicate enqueue)", got)
	}
}

func TestRebuildProjectLayoutRequiresSuccessfulAnalysis(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	// 只有失败的 code_analysis，无成功版本。
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusFailed,
		time.Date(2026, 6, 12, 1, 2, 3, 0, time.UTC))

	svc := NewService(NewGormRepository(db), config.GraphConfig{})

	_, err := svc.RebuildProjectLayout(context.Background(), projectID, ownerID)
	if err != ErrNoSuccessfulAnalysisForLayout {
		t.Fatalf("err = %v, want %v", err, ErrNoSuccessfulAnalysisForLayout)
	}
	if got := countLayoutRebuildJobs(t, db, projectID); got != 0 {
		t.Fatalf("enqueued %d layout_rebuild job(s) without successful analysis, want 0", got)
	}
}

func TestRebuildProjectLayoutHandlerReturnsAccepted(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	completedAt := time.Date(2026, 6, 12, 3, 4, 5, 6000, time.UTC)
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	insertLayoutRebuildJob(t, db, projectID, models.JobTypeCodeAnalysis, models.JobStatusSuccess, completedAt)

	svc := NewService(NewGormRepository(db), config.GraphConfig{})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(ownerID))

	req := httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+projectID.String()+"/graph/layout/rebuild", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusAccepted {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusAccepted, rec.Body.String())
	}
	var resp LayoutRebuildResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if resp.Status != LayoutRebuildStarted {
		t.Fatalf("response status = %q, want %q", resp.Status, LayoutRebuildStarted)
	}
	if got := countLayoutRebuildJobs(t, db, projectID); got != 1 {
		t.Fatalf("handler enqueued %d layout_rebuild job(s), want 1", got)
	}
}

func TestRebuildProjectLayoutHandlerConflictWithoutAnalysis(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	svc := NewService(NewGormRepository(db), config.GraphConfig{})
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(ownerID))

	req := httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+projectID.String()+"/graph/layout/rebuild", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusConflict {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusConflict, rec.Body.String())
	}
}

func layoutRebuildTestAuth(userID uuid.UUID) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Set(middleware.ContextKeyUserID, userID)
		c.Next()
	}
}

func newLayoutRebuildTestDB(t *testing.T) *gorm.DB {
	t.Helper()

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	// :memory: 数据库是「每连接一份」；事务在一条连接上、随后断言查询在另一条连接上
	// 会看不到刚写入的行。锁定单连接确保事务与断言共享同一份内存库。
	if sqlDB, err := db.DB(); err == nil {
		sqlDB.SetMaxOpenConns(1)
	}
	mustExecLayoutRebuild(t, db, `CREATE TABLE projects (
		id text primary key,
		owner_id text not null,
		name text not null,
		description text,
		visibility text not null default 'private',
		source_type text not null,
		source_url text,
		language text,
		created_at datetime,
		updated_at datetime,
		deleted_at datetime
	)`)
	mustExecLayoutRebuild(t, db, `CREATE TABLE jobs (
		id text primary key,
		project_id text not null,
		status text not null,
		job_type text not null,
		priority integer,
		queue_lane text not null default 'interactive',
		available_at datetime,
		max_attempts integer not null default 0,
		error_class text not null default 'unknown',
		worker_id text,
		language text not null,
		commit_hash text,
		analyzer_version text,
		progress integer,
		options text,
		error_message text,
		attempts integer,
		locked_at datetime,
		started_at datetime,
		completed_at datetime,
		created_at datetime,
		updated_at datetime
	)`)
	return db
}

func insertLayoutRebuildProject(t *testing.T, db *gorm.DB, projectID, ownerID uuid.UUID) {
	t.Helper()
	now := time.Now().UTC()
	mustExecLayoutRebuild(t, db,
		`INSERT INTO projects (id, owner_id, name, visibility, source_type, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		projectID.String(), ownerID.String(), "layout-test", string(models.VisibilityPrivate), string(models.SourceTypeZipUpload), now, now)
}

func insertLayoutRebuildJob(t *testing.T, db *gorm.DB, projectID uuid.UUID, jobType models.JobType, status models.JobStatus, completedAt time.Time) {
	t.Helper()
	now := time.Now().UTC()
	var completed any
	if !completedAt.IsZero() {
		completed = completedAt
	}
	mustExecLayoutRebuild(t, db,
		`INSERT INTO jobs (id, project_id, status, job_type, priority, language, completed_at, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		uuid.New().String(), projectID.String(), string(status), string(jobType), models.PriorityDefault, "go", completed, now, now)
}

func loadLayoutRebuildJobs(t *testing.T, db *gorm.DB, projectID uuid.UUID) []models.Job {
	t.Helper()
	var jobs []models.Job
	if err := db.Where("project_id = ? AND job_type = ?", projectID, models.JobTypeLayoutRebuild).
		Find(&jobs).Error; err != nil {
		t.Fatalf("load layout_rebuild jobs: %v", err)
	}
	return jobs
}

func countLayoutRebuildJobs(t *testing.T, db *gorm.DB, projectID uuid.UUID) int {
	t.Helper()
	return len(loadLayoutRebuildJobs(t, db, projectID))
}

func mustExecLayoutRebuild(t *testing.T, db *gorm.DB, stmt string, args ...any) {
	t.Helper()
	if err := db.Exec(stmt, args...).Error; err != nil {
		t.Fatalf("exec %q: %v", stmt, err)
	}
}
