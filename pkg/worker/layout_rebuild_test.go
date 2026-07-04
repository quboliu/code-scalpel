package worker

import (
	"context"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
)

// fakeLayoutPrecomputer 记录 ComputeProjectLayout 的调用参数。
type fakeLayoutPrecomputer struct {
	calls        int
	gotProjectID uuid.UUID
	gotVersion   string
	err          error
}

func (f *fakeLayoutPrecomputer) ComputeProjectLayout(ctx context.Context, projectID uuid.UUID, analysisVersion string) error {
	f.calls++
	f.gotProjectID = projectID
	f.gotVersion = analysisVersion
	return f.err
}

func discardWorkerLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}

func newLayoutWorkerTestDB(t *testing.T) *gorm.DB {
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
	if err := db.Exec(`CREATE TABLE jobs (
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
	)`).Error; err != nil {
		t.Fatalf("create jobs table: %v", err)
	}
	return db
}

func insertWorkerJob(t *testing.T, db *gorm.DB, job models.Job) {
	t.Helper()
	if job.ID == uuid.Nil {
		job.ID = uuid.New()
	}
	if job.Language == "" {
		job.Language = "go"
	}
	if err := db.Exec(
		`INSERT INTO jobs (id, project_id, status, job_type, priority, language, options, completed_at, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		job.ID.String(), job.ProjectID.String(), string(job.Status), string(job.JobType),
		job.Priority, job.Language, job.Options, completedAtArg(job.CompletedAt),
		time.Now().UTC(), time.Now().UTC(),
	).Error; err != nil {
		t.Fatalf("insert job: %v", err)
	}
}

func completedAtArg(t *time.Time) any {
	if t == nil {
		return nil
	}
	return *t
}

// executeJob 把 layout_rebuild job 路由到 layoutPrecomputer，且不走分析旧路径。
func TestExecuteJobLayoutRebuildUsesOptionsVersion(t *testing.T) {
	db := newLayoutWorkerTestDB(t)
	projectID := uuid.New()
	jobID := uuid.New()
	insertWorkerJob(t, db, models.Job{
		ID:        jobID,
		ProjectID: projectID,
		Status:    models.JobStatusProcessing,
		JobType:   models.JobTypeLayoutRebuild,
		Options:   `{"analysis_version":"2026-06-12T03:04:05.000006Z"}`,
	})

	fake := &fakeLayoutPrecomputer{}
	legacyCalled := false
	w := &Worker{
		db:                 db,
		queue:              queue.New(db),
		layoutPrecomputer:  fake,
		language:           "go",
		layoutBuildTimeout: time.Minute,
		logger:             discardWorkerLogger(),
		executeJobLegacyFunc: func(context.Context, *models.Job) error {
			legacyCalled = true
			return nil
		},
	}

	job := &models.Job{
		ID:        jobID,
		ProjectID: projectID,
		JobType:   models.JobTypeLayoutRebuild,
		Options:   `{"analysis_version":"2026-06-12T03:04:05.000006Z"}`,
	}
	if err := w.executeJob(context.Background(), job); err != nil {
		t.Fatalf("executeJob() error = %v", err)
	}
	if legacyCalled {
		t.Fatal("layout_rebuild job should not run the legacy analysis path")
	}
	if fake.calls != 1 {
		t.Fatalf("ComputeProjectLayout calls = %d, want 1", fake.calls)
	}
	if fake.gotProjectID != projectID {
		t.Fatalf("projectID = %s, want %s", fake.gotProjectID, projectID)
	}
	if fake.gotVersion != "2026-06-12T03:04:05.000006Z" {
		t.Fatalf("version = %q, want from options", fake.gotVersion)
	}
}

// Options 缺失时回退到最新成功 code_analysis 的 completed_at。
func TestExecuteJobLayoutRebuildFallsBackToLatestCodeAnalysis(t *testing.T) {
	db := newLayoutWorkerTestDB(t)
	projectID := uuid.New()
	latest := time.Date(2026, 6, 12, 9, 8, 7, 654321000, time.UTC)
	older := latest.Add(-2 * time.Hour)
	insertWorkerJob(t, db, models.Job{ProjectID: projectID, Status: models.JobStatusSuccess, JobType: models.JobTypeCodeAnalysis, CompletedAt: &older})
	insertWorkerJob(t, db, models.Job{ProjectID: projectID, Status: models.JobStatusSuccess, JobType: models.JobTypeCodeAnalysis, CompletedAt: &latest})

	jobID := uuid.New()
	insertWorkerJob(t, db, models.Job{ID: jobID, ProjectID: projectID, Status: models.JobStatusProcessing, JobType: models.JobTypeLayoutRebuild})

	fake := &fakeLayoutPrecomputer{}
	w := &Worker{
		db:                 db,
		queue:              queue.New(db),
		layoutPrecomputer:  fake,
		language:           "go",
		layoutBuildTimeout: time.Minute,
		logger:             discardWorkerLogger(),
	}

	job := &models.Job{ID: jobID, ProjectID: projectID, JobType: models.JobTypeLayoutRebuild}
	if err := w.executeLayoutRebuild(context.Background(), job); err != nil {
		t.Fatalf("executeLayoutRebuild() error = %v", err)
	}
	if fake.calls != 1 {
		t.Fatalf("ComputeProjectLayout calls = %d, want 1", fake.calls)
	}
	want := latest.UTC().Format(time.RFC3339Nano)
	if fake.gotVersion != want {
		t.Fatalf("version = %q, want %q", fake.gotVersion, want)
	}
}

// 无任何成功 code_analysis 且 Options 缺失时，应报错不调用 precomputer。
func TestExecuteJobLayoutRebuildNoVersionFails(t *testing.T) {
	db := newLayoutWorkerTestDB(t)
	projectID := uuid.New()
	jobID := uuid.New()
	insertWorkerJob(t, db, models.Job{ID: jobID, ProjectID: projectID, Status: models.JobStatusProcessing, JobType: models.JobTypeLayoutRebuild})

	fake := &fakeLayoutPrecomputer{}
	w := &Worker{
		db:                 db,
		queue:              queue.New(db),
		layoutPrecomputer:  fake,
		language:           "go",
		layoutBuildTimeout: time.Minute,
		logger:             discardWorkerLogger(),
	}
	job := &models.Job{ID: jobID, ProjectID: projectID, JobType: models.JobTypeLayoutRebuild}
	if err := w.executeLayoutRebuild(context.Background(), job); err == nil {
		t.Fatal("expected error when no analysis version is available")
	}
	if fake.calls != 0 {
		t.Fatalf("ComputeProjectLayout calls = %d, want 0", fake.calls)
	}
}

// 记录型 fakes，用于断言后置钩子是否触发依赖。
type recordingArtifactDispatcher struct{ calls chan uuid.UUID }

func (r *recordingArtifactDispatcher) Dispatch(ctx context.Context, projectID uuid.UUID, analysisVersion string) error {
	r.calls <- projectID
	return nil
}

type recordingEmbeddingGenerator struct{ calls chan string }

func (r *recordingEmbeddingGenerator) GenerateAndStore(ctx context.Context, projectID string) (int, error) {
	r.calls <- projectID
	return 0, nil
}

type recordingInsightsPrebuilder struct{ calls chan uuid.UUID }

func (r *recordingInsightsPrebuilder) PrebuildProjectInsights(ctx context.Context, projectID uuid.UUID) error {
	r.calls <- projectID
	return nil
}

// C：layout_rebuild job 跳过全部分析后置钩子（布局/产物/嵌入/洞察/事件）。
func TestPostSuccessHooksSkippedForLayoutRebuild(t *testing.T) {
	dispatcher := &recordingArtifactDispatcher{calls: make(chan uuid.UUID, 1)}
	embed := &recordingEmbeddingGenerator{calls: make(chan string, 1)}
	insights := &recordingInsightsPrebuilder{calls: make(chan uuid.UUID, 1)}
	precomp := &fakeLayoutPrecomputer{}

	w := &Worker{
		language:               "go",
		logger:                 discardWorkerLogger(),
		artifactDispatcher:     dispatcher,
		embeddingGenerator:     embed,
		insightsPrebuilder:     insights,
		insightsBuildOnSuccess: true,
		insightsPrebuildSem:    make(chan struct{}, 1),
		layoutPrecomputer:      precomp,
		layoutBuildOnSuccess:   true,
		layoutPrebuildSem:      make(chan struct{}, 1),
	}

	now := time.Now().UTC()
	job := &models.Job{ID: uuid.New(), ProjectID: uuid.New(), JobType: models.JobTypeLayoutRebuild, CompletedAt: &now}

	// 各 trigger 对 layout_rebuild 在 guard 处同步 return，不会启动 goroutine。
	w.triggerArtifactDispatch(job)
	w.triggerEmbeddingGeneration(job)
	w.triggerInsightsPrebuild(job)
	w.triggerLayoutPrecompute(job)
	w.publishAnalysisCompleted(job) // eventPublisher 为 nil 也不应被触达

	if len(dispatcher.calls) != 0 {
		t.Fatal("artifact dispatch should be skipped for layout_rebuild")
	}
	if len(embed.calls) != 0 {
		t.Fatal("embedding generation should be skipped for layout_rebuild")
	}
	if len(insights.calls) != 0 {
		t.Fatal("insights prebuild should be skipped for layout_rebuild")
	}
	if precomp.calls != 0 {
		t.Fatal("layout precompute should NOT re-trigger for layout_rebuild")
	}
}

// 正向对照：code_analysis job 仍会触发产物分发（证明 guard 是按类型而非一刀切）。
func TestPostSuccessHookDispatchesForCodeAnalysis(t *testing.T) {
	dispatcher := &recordingArtifactDispatcher{calls: make(chan uuid.UUID, 1)}
	w := &Worker{
		language:           "go",
		logger:             discardWorkerLogger(),
		artifactDispatcher: dispatcher,
	}
	projectID := uuid.New()
	job := &models.Job{ID: uuid.New(), ProjectID: projectID, JobType: models.JobTypeCodeAnalysis}

	w.triggerArtifactDispatch(job)

	select {
	case got := <-dispatcher.calls:
		if got != projectID {
			t.Fatalf("dispatched projectID = %s, want %s", got, projectID)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("expected artifact dispatch for code_analysis job")
	}
}
