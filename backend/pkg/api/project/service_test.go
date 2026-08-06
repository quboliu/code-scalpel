package project

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type fakeSourceImporter struct {
	err       error
	calls     int
	projectID uuid.UUID
	sourceURL string
}

func (f *fakeSourceImporter) ImportSource(_ context.Context, projectID uuid.UUID, sourceURL string) error {
	f.calls++
	f.projectID = projectID
	f.sourceURL = sourceURL
	return f.err
}

func TestCreateGitURLProjectImportsSourceArchive(t *testing.T) {
	db := newProjectServiceTestDB(t)
	ownerID := uuid.New()
	importer := &fakeSourceImporter{}
	svc := NewService(NewGormRepository(db), importer)

	project, err := svc.CreateWithContext(context.Background(), ownerID, CreateProjectRequest{
		Name:       "gin",
		Visibility: "private",
		SourceType: "git_url",
		SourceURL:  " https://github.com/gin-gonic/gin ",
		Language:   "go",
	})
	if err != nil {
		t.Fatalf("CreateWithContext returned error: %v", err)
	}

	if importer.calls != 1 {
		t.Fatalf("import calls = %d, want 1", importer.calls)
	}
	if importer.projectID != project.ID {
		t.Fatalf("import projectID = %s, want %s", importer.projectID, project.ID)
	}
	if importer.sourceURL != "https://github.com/gin-gonic/gin" {
		t.Fatalf("import sourceURL = %q, want trimmed GitHub URL", importer.sourceURL)
	}
	if project.SourceType != models.SourceTypeGitURL {
		t.Fatalf("source type = %q, want git_url", project.SourceType)
	}
	if project.SourceURL != "https://github.com/gin-gonic/gin" {
		t.Fatalf("project source URL = %q, want trimmed GitHub URL", project.SourceURL)
	}
}

func TestCreateGitURLProjectRequiresSourceURL(t *testing.T) {
	db := newProjectServiceTestDB(t)
	svc := NewService(NewGormRepository(db), &fakeSourceImporter{})

	_, err := svc.CreateWithContext(context.Background(), uuid.New(), CreateProjectRequest{
		Name:       "missing-source",
		Visibility: "private",
		SourceType: "git_url",
		Language:   "go",
	})
	if !errors.Is(err, ErrSourceURLRequired) {
		t.Fatalf("CreateWithContext error = %v, want ErrSourceURLRequired", err)
	}
}

func TestCreateGitURLProjectDeletesVisibleRowWhenImportFails(t *testing.T) {
	db := newProjectServiceTestDB(t)
	importer := &fakeSourceImporter{err: errors.New("download failed")}
	svc := NewService(NewGormRepository(db), importer)

	_, err := svc.CreateWithContext(context.Background(), uuid.New(), CreateProjectRequest{
		Name:       "bad-source",
		Visibility: "private",
		SourceType: "git_url",
		SourceURL:  "https://github.com/owner/missing",
		Language:   "go",
	})
	var importErr *SourceImportError
	if !errors.As(err, &importErr) {
		t.Fatalf("CreateWithContext error = %v, want SourceImportError", err)
	}

	var count int64
	if err := db.Model(&models.Project{}).Count(&count).Error; err != nil {
		t.Fatalf("count projects: %v", err)
	}
	if count != 0 {
		t.Fatalf("visible project count = %d, want 0", count)
	}
}

func TestListWithFilterReturnsFacetMetadataAndSorts(t *testing.T) {
	db := newProjectServiceTestDB(t)
	ownerID := uuid.New()
	now := time.Date(2026, 6, 27, 5, 0, 0, 0, time.UTC)
	large := insertProjectRow(t, db, ownerID, "gin-large", "go", "https://github.com/gin-gonic/gin", now)
	small := insertProjectRow(t, db, ownerID, "fiber-small", "go", "git@github.com:gofiber/fiber.git", now.Add(-time.Hour))
	other := insertProjectRow(t, db, ownerID, "rust-tool", "rust", "https://gitlab.com/acme/rust-tool", now.Add(-2*time.Hour))

	insertJobRow(t, db, large.ID, models.JobStatusSuccess, now.Add(10*time.Minute))
	insertJobRow(t, db, small.ID, models.JobStatusSuccess, now.Add(5*time.Minute))
	insertJobRow(t, db, other.ID, models.JobStatusFailed, now.Add(15*time.Minute))

	insertFingerprintRow(t, db, large.ID, "cmd/server/main.go", "go")
	insertFingerprintRow(t, db, large.ID, "cmd/server/main_test.go", "go")
	insertFingerprintRow(t, db, large.ID, "README.md", "markdown")
	insertFingerprintRow(t, db, small.ID, "app/main.go", "go")
	insertFingerprintRow(t, db, other.ID, "src/lib.rs", "rust")

	insertInsightSnapshotRow(t, db, large.ID, now.Add(11*time.Minute), map[string]any{
		"summary": map[string]any{"entities_total": 120, "functions": 80, "methods": 12, "packages": 5, "calls": 400, "loc": 9000},
		"hot_libraries": []map[string]any{
			{"name": "gin", "entity_count": 30},
		},
		"cross_package_calls": []map[string]any{{"calls": 9}, {"calls": 4}},
		"entry_functions":     []map[string]any{{"name": "main"}},
		"cyclic_packages":     []map[string]any{{"left": "a", "right": "b"}},
	})
	insertInsightSnapshotRow(t, db, small.ID, now.Add(6*time.Minute), map[string]any{
		"summary":       map[string]any{"entities_total": 40, "functions": 25, "packages": 2, "calls": 100},
		"hot_libraries": []map[string]any{{"name": "fiber", "entity_count": 10}},
	})

	svc := NewService(NewGormRepository(db))
	items, total, err := svc.ListWithFilter(ownerID, ListProjectsQuery{
		Page:        1,
		PageSize:    10,
		Status:      "analyzed",
		Language:    "go",
		Framework:   "gin,fiber",
		MinEntities: 20,
		Sort:        "entities_desc",
	})
	if err != nil {
		t.Fatalf("ListWithFilter returned error: %v", err)
	}
	if total != 2 || len(items) != 2 {
		t.Fatalf("total=%d len=%d, want two analyzed Go projects", total, len(items))
	}
	if items[0].Project.ID != large.ID || items[1].Project.ID != small.ID {
		t.Fatalf("order = %s, %s; want entities_desc large then small", items[0].Project.Name, items[1].Project.Name)
	}
	meta := items[0].Metadata
	if meta.AnalysisStatus != "analyzed" || meta.AnalyzedAt == nil || !meta.AnalyzedAt.Equal(now.Add(10*time.Minute)) {
		t.Fatalf("analysis metadata = %#v, want analyzed at latest completion", meta)
	}
	if meta.Stats.EntitiesTotal != 120 || meta.Stats.Functions != 80 || meta.Stats.Calls != 400 || meta.Stats.Loc != 9000 {
		t.Fatalf("stats = %#v, want snapshot summary", meta.Stats)
	}
	if meta.FileCount != 3 || meta.Languages["go"] != 2 || meta.Languages["markdown"] != 1 {
		t.Fatalf("file metadata = count %d languages %#v, want fingerprint aggregation", meta.FileCount, meta.Languages)
	}
	if !meta.HasTests || meta.TestFileCount != 1 {
		t.Fatalf("test metadata = has %v count %d, want one test file", meta.HasTests, meta.TestFileCount)
	}
	if meta.Host != "github.com" || len(meta.Frameworks) != 1 || meta.Frameworks[0].Name != "gin" {
		t.Fatalf("host/frameworks = %q %#v, want github.com/gin", meta.Host, meta.Frameworks)
	}
	if !meta.Architecture.HasCyclicPackages || meta.Architecture.CyclicCount != 1 ||
		meta.Architecture.EntryPointCount != 1 || meta.Architecture.CrossPackageCalls != 13 {
		t.Fatalf("architecture = %#v, want snapshot-derived architecture summary", meta.Architecture)
	}

	hasTests := true
	testItems, testTotal, err := svc.ListWithFilter(ownerID, ListProjectsQuery{
		Page:     1,
		PageSize: 10,
		HasTests: &hasTests,
		Sort:     "name",
	})
	if err != nil {
		t.Fatalf("ListWithFilter has_tests returned error: %v", err)
	}
	if testTotal != 1 || len(testItems) != 1 || testItems[0].Project.ID != large.ID {
		t.Fatalf("has_tests result total=%d items=%#v, want only large project", testTotal, testItems)
	}
}

func newProjectServiceTestDB(t *testing.T) *gorm.DB {
	t.Helper()

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if sqlDB, err := db.DB(); err == nil {
		sqlDB.SetMaxOpenConns(1)
	}
	db.Callback().Create().Before("gorm:create").Register("project_service_generate_uuid", func(tx *gorm.DB) {
		if project, ok := tx.Statement.Dest.(*models.Project); ok && project.ID == uuid.Nil {
			project.ID = uuid.New()
			tx.Statement.SetColumn("ID", project.ID)
		}
	})
	mustExecProjectService(t, db, `CREATE TABLE projects (
		id text primary key,
		owner_id text not null,
		name text not null,
		description text,
		visibility text not null default 'private',
		source_type text not null,
		source_url text,
		language text,
		latest_successful_run_id text,
		latest_successful_completed_at datetime,
		created_at datetime,
		updated_at datetime,
		deleted_at datetime
	)`)
	mustExecProjectService(t, db, `CREATE TABLE jobs (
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
		language text,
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
	mustExecProjectService(t, db, `CREATE TABLE project_file_fingerprints (
		project_id text not null,
		file_path text not null,
		language text not null
	)`)
	mustExecProjectService(t, db, `CREATE TABLE graph_insight_snapshots (
		id text primary key,
		project_id text not null,
		version text not null,
		payload text not null,
		built_at datetime,
		created_at datetime,
		updated_at datetime
	)`)
	return db
}

func mustExecProjectService(t *testing.T, db *gorm.DB, sql string) {
	t.Helper()
	if err := db.Exec(sql).Error; err != nil {
		t.Fatalf("exec sql: %v", err)
	}
}

func insertProjectRow(t *testing.T, db *gorm.DB, ownerID uuid.UUID, name, language, sourceURL string, at time.Time) models.Project {
	t.Helper()
	project := models.Project{
		ID:         uuid.New(),
		OwnerID:    ownerID,
		Name:       name,
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeGitURL,
		SourceURL:  sourceURL,
		Language:   language,
		CreatedAt:  at,
		UpdatedAt:  at,
	}
	if err := db.Create(&project).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
	return project
}

func insertJobRow(t *testing.T, db *gorm.DB, projectID uuid.UUID, status models.JobStatus, completedAt time.Time) {
	t.Helper()
	if err := db.Exec(
		`INSERT INTO jobs (id, project_id, status, job_type, language, completed_at, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		uuid.New().String(), projectID.String(), string(status), string(models.JobTypeCodeAnalysis), "go",
		completedAt, completedAt, completedAt,
	).Error; err != nil {
		t.Fatalf("insert job: %v", err)
	}
}

func insertFingerprintRow(t *testing.T, db *gorm.DB, projectID uuid.UUID, path, language string) {
	t.Helper()
	if err := db.Exec(
		`INSERT INTO project_file_fingerprints (project_id, file_path, language) VALUES (?, ?, ?)`,
		projectID.String(), path, language,
	).Error; err != nil {
		t.Fatalf("insert fingerprint: %v", err)
	}
}

func insertInsightSnapshotRow(t *testing.T, db *gorm.DB, projectID uuid.UUID, builtAt time.Time, payload map[string]any) {
	t.Helper()
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatalf("marshal payload: %v", err)
	}
	if err := db.Exec(
		`INSERT INTO graph_insight_snapshots (id, project_id, version, payload, built_at, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		uuid.New().String(), projectID.String(), builtAt.Format(time.RFC3339Nano), string(raw), builtAt, builtAt, builtAt,
	).Error; err != nil {
		t.Fatalf("insert insight snapshot: %v", err)
	}
}
