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

type layoutComputeCall struct {
	projectID       uuid.UUID
	analysisVersion string
}

type fakeLayoutPrecomputer struct {
	calls   chan layoutComputeCall
	release chan struct{}
	done    chan struct{}
}

func (f *fakeLayoutPrecomputer) ComputeProjectLayout(ctx context.Context, projectID uuid.UUID, analysisVersion string) error {
	if f.calls != nil {
		f.calls <- layoutComputeCall{projectID: projectID, analysisVersion: analysisVersion}
	}
	defer func() {
		if f.done != nil {
			f.done <- struct{}{}
		}
	}()
	if f.release == nil {
		return nil
	}
	select {
	case <-f.release:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func TestRebuildProjectLayoutRequiresOwner(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	otherID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)

	precomputer := &fakeLayoutPrecomputer{calls: make(chan layoutComputeCall, 1)}
	svc := NewService(db, nil, config.GraphConfig{}).WithLayoutPrecomputer(precomputer)
	handler := NewHandler(svc)
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), layoutRebuildTestAuth(otherID))

	req := httptest.NewRequest(http.MethodPost, "/api/v1/projects/"+projectID.String()+"/graph/layout/rebuild", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d, body=%s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
	select {
	case call := <-precomputer.calls:
		t.Fatalf("precomputer called for non-owner: %+v", call)
	default:
	}
}

func TestRebuildProjectLayoutReturnsAlreadyRunning(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	insertLayoutRebuildJob(t, db, projectID, models.JobStatusSuccess, time.Date(2026, 6, 12, 1, 2, 3, 456789000, time.UTC))

	precomputer := &fakeLayoutPrecomputer{
		calls:   make(chan layoutComputeCall, 1),
		release: make(chan struct{}),
		done:    make(chan struct{}, 1),
	}
	svc := NewService(db, nil, config.GraphConfig{}).WithLayoutPrecomputer(precomputer)

	status, err := svc.RebuildProjectLayout(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("first rebuild returned error: %v", err)
	}
	if status != LayoutRebuildStarted {
		t.Fatalf("first status = %q, want %q", status, LayoutRebuildStarted)
	}
	select {
	case <-precomputer.calls:
	case <-time.After(time.Second):
		t.Fatal("first rebuild did not start")
	}

	status, err = svc.RebuildProjectLayout(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("second rebuild returned error: %v", err)
	}
	if status != LayoutRebuildAlreadyRunning {
		t.Fatalf("second status = %q, want %q", status, LayoutRebuildAlreadyRunning)
	}

	close(precomputer.release)
	select {
	case <-precomputer.done:
	case <-time.After(time.Second):
		t.Fatal("first rebuild did not finish")
	}
}

func TestRebuildProjectLayoutUsesLatestSuccessfulJobVersion(t *testing.T) {
	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	older := time.Date(2026, 6, 12, 1, 0, 0, 123000000, time.FixedZone("SGT", 8*60*60))
	latest := time.Date(2026, 6, 12, 2, 0, 0, 987654321, time.UTC)
	failedLater := latest.Add(time.Hour)
	insertLayoutRebuildJob(t, db, projectID, models.JobStatusSuccess, older)
	insertLayoutRebuildJob(t, db, projectID, models.JobStatusSuccess, latest)
	insertLayoutRebuildJob(t, db, projectID, models.JobStatusFailed, failedLater)

	precomputer := &fakeLayoutPrecomputer{calls: make(chan layoutComputeCall, 1), done: make(chan struct{}, 1)}
	svc := NewService(db, nil, config.GraphConfig{}).WithLayoutPrecomputer(precomputer)

	status, err := svc.RebuildProjectLayout(context.Background(), projectID, ownerID)
	if err != nil {
		t.Fatalf("rebuild returned error: %v", err)
	}
	if status != LayoutRebuildStarted {
		t.Fatalf("status = %q, want %q", status, LayoutRebuildStarted)
	}

	var call layoutComputeCall
	select {
	case call = <-precomputer.calls:
	case <-time.After(time.Second):
		t.Fatal("precomputer was not called")
	}
	if call.projectID != projectID {
		t.Fatalf("projectID = %s, want %s", call.projectID, projectID)
	}
	wantVersion := latest.UTC().Format(time.RFC3339Nano)
	if call.analysisVersion != wantVersion {
		t.Fatalf("analysisVersion = %q, want %q", call.analysisVersion, wantVersion)
	}

	select {
	case <-precomputer.done:
	case <-time.After(time.Second):
		t.Fatal("rebuild did not finish")
	}
}

func TestRebuildProjectLayoutHandlerReturnsAccepted(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newLayoutRebuildTestDB(t)
	projectID := uuid.New()
	ownerID := uuid.New()
	completedAt := time.Date(2026, 6, 12, 3, 4, 5, 6000, time.UTC)
	insertLayoutRebuildProject(t, db, projectID, ownerID)
	insertLayoutRebuildJob(t, db, projectID, models.JobStatusSuccess, completedAt)

	precomputer := &fakeLayoutPrecomputer{calls: make(chan layoutComputeCall, 1), done: make(chan struct{}, 1)}
	svc := NewService(db, nil, config.GraphConfig{}).WithLayoutPrecomputer(precomputer)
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
	select {
	case <-precomputer.calls:
	case <-time.After(time.Second):
		t.Fatal("precomputer was not called")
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

func insertLayoutRebuildJob(t *testing.T, db *gorm.DB, projectID uuid.UUID, status models.JobStatus, completedAt time.Time) {
	t.Helper()
	now := time.Now().UTC()
	mustExecLayoutRebuild(t, db,
		`INSERT INTO jobs (id, project_id, status, job_type, priority, language, completed_at, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		uuid.New().String(), projectID.String(), string(status), string(models.JobTypeCodeAnalysis), models.PriorityDefault, "go", completedAt, now, now)
}

func mustExecLayoutRebuild(t *testing.T, db *gorm.DB, stmt string, args ...any) {
	t.Helper()
	if err := db.Exec(stmt, args...).Error; err != nil {
		t.Fatalf("exec %q: %v", stmt, err)
	}
}
