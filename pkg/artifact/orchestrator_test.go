package artifact

import (
	"context"
	"errors"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
	memstore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"gorm.io/gorm"
)

var require = testRequire{}

type testRequire struct{}

func (testRequire) NoError(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func (testRequire) Equal(t *testing.T, want, got any) {
	t.Helper()
	if !reflect.DeepEqual(want, got) {
		t.Fatalf("not equal\nwant: %#v\ngot:  %#v", want, got)
	}
}

func TestProcessorDefaultTrackTimeoutsAreBounded(t *testing.T) {
	p := NewProcessor(nil, nil)
	require.Equal(t, 5*time.Minute, p.timeoutForTrack(models.ArtifactTrackEnrich))
	require.Equal(t, 8*time.Minute, p.timeoutForTrack(models.ArtifactTrackLexicon))
	require.Equal(t, 8*time.Minute, p.timeoutForTrack(models.ArtifactTrackProfile))
	require.Equal(t, 5*time.Minute, p.timeoutForTrack(models.ArtifactTrackDiagram))
}

func (testRequire) Len(t *testing.T, value any, want int) {
	t.Helper()
	got := reflect.ValueOf(value).Len()
	if got != want {
		t.Fatalf("unexpected len: want %d got %d", want, got)
	}
}

func (testRequire) True(t *testing.T, got bool) {
	t.Helper()
	if !got {
		t.Fatalf("expected true")
	}
}

func (testRequire) False(t *testing.T, got bool) {
	t.Helper()
	if got {
		t.Fatalf("expected false")
	}
}

func testArtifactDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	require.NoError(t, db.Exec(`
		CREATE TABLE jobs (
			id text PRIMARY KEY,
			project_id text NOT NULL,
			status text NOT NULL,
			job_type text NOT NULL,
			priority integer NOT NULL DEFAULT 5,
			queue_lane text NOT NULL DEFAULT 'interactive',
			available_at datetime,
			max_attempts integer NOT NULL DEFAULT 0,
			error_class text NOT NULL DEFAULT 'unknown',
			worker_id text,
			language text NOT NULL,
			commit_hash text,
			analyzer_version text,
			progress integer DEFAULT 0,
			options text,
			error_message text,
			attempts integer DEFAULT 0,
			locked_at datetime,
			started_at datetime,
			completed_at datetime,
			created_at datetime,
			updated_at datetime
		)
	`).Error)
	require.NoError(t, db.Exec(`
		CREATE TABLE artifact_runs (
			id text PRIMARY KEY,
			project_id text NOT NULL,
			analysis_version text NOT NULL,
			track text NOT NULL,
			status text NOT NULL,
			job_id text,
			attempt integer NOT NULL DEFAULT 0,
			error_message text,
			space_item_id text,
			lexicon_term_count integer NOT NULL DEFAULT 0,
			artifact_meta text NOT NULL DEFAULT '{}',
			started_at datetime,
			finished_at datetime,
			created_at datetime,
			updated_at datetime
		)
	`).Error)
	require.NoError(t, db.Exec(`CREATE UNIQUE INDEX uq_artifact_runs_identity ON artifact_runs(project_id, analysis_version, track)`).Error)
	return db
}

func TestOrchestratorDispatchIsIdempotent(t *testing.T) {
	db := testArtifactDB(t)
	orchestrator := NewOrchestrator(db, nil)
	ctx := context.Background()
	projectID := uuid.New()

	first, err := orchestrator.Dispatch(ctx, projectID, "analysis-1")
	require.NoError(t, err)
	second, err := orchestrator.Dispatch(ctx, projectID, "analysis-1")
	require.NoError(t, err)

	require.Len(t, first.Runs, 4)
	require.Len(t, second.Runs, 4)
	var jobs int64
	require.NoError(t, db.Model(&models.Job{}).Count(&jobs).Error)
	require.Equal(t, int64(4), jobs)

	for _, track := range AllTracks {
		require.True(t, first.Dispatched[track])
		require.False(t, second.Dispatched[track])
		require.Equal(t, first.Runs[track].ID, second.Runs[track].ID)
	}
}

func TestOrchestratorDispatchInheritsBatchLaneFromSourceJob(t *testing.T) {
	db := testArtifactDB(t)
	orchestrator := NewOrchestrator(db, nil)
	ctx := context.Background()
	projectID := uuid.New()
	sourceJobID := uuid.New()
	require.NoError(t, db.Create(&models.Job{
		ID:        sourceJobID,
		ProjectID: projectID,
		Status:    models.JobStatusSuccess,
		JobType:   models.JobTypeCodeAnalysis,
		Priority:  models.PriorityDefault,
		QueueLane: models.JobQueueLaneBatch,
		Language:  "go",
		CreatedAt: time.Now().UTC(),
		UpdatedAt: time.Now().UTC(),
	}).Error)

	_, err := orchestrator.Dispatch(ctx, projectID, sourceJobID.String())
	require.NoError(t, err)

	var jobs []models.Job
	require.NoError(t, db.Where("job_type IN ?", artifactJobTypes()).Find(&jobs).Error)
	require.Len(t, jobs, 4)
	for _, job := range jobs {
		require.Equal(t, models.JobQueueLaneBatch, job.QueueLane)
	}
}

func TestProcessorIsolatesTrackFailure(t *testing.T) {
	db := testArtifactDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	_, err := NewOrchestrator(db, nil).Dispatch(ctx, projectID, "analysis-2")
	require.NoError(t, err)

	processor := NewProcessor(db, map[models.ArtifactTrack]Handler{
		models.ArtifactTrackEnrich: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			return HandlerResult{Status: models.ArtifactRunStatusSucceeded, Meta: map[string]any{"ok": true}}, nil
		}),
		models.ArtifactTrackLexicon: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			return HandlerResult{}, errors.New("lexicon provider down")
		}),
		models.ArtifactTrackProfile: StubHandler(models.ArtifactTrackProfile),
		models.ArtifactTrackDiagram: StubHandler(models.ArtifactTrackDiagram),
	})
	processor.processAvailable(ctx)

	runs := map[models.ArtifactTrack]models.ArtifactRun{}
	var all []models.ArtifactRun
	require.NoError(t, db.Find(&all).Error)
	for _, run := range all {
		runs[run.Track] = run
	}
	require.Equal(t, models.ArtifactRunStatusSucceeded, runs[models.ArtifactTrackEnrich].Status)
	require.Equal(t, models.ArtifactRunStatusPending, runs[models.ArtifactTrackLexicon].Status)
	require.Equal(t, models.ArtifactRunStatusPending, runs[models.ArtifactTrackProfile].Status)
	require.Equal(t, models.ArtifactRunStatusSkipped, runs[models.ArtifactTrackDiagram].Status)
	require.Equal(t, 1, runs[models.ArtifactTrackLexicon].Attempt)
	var lexiconJob models.Job
	require.NoError(t, db.First(&lexiconJob, "id = ?", *runs[models.ArtifactTrackLexicon].JobID).Error)
	require.Equal(t, models.JobStatusPending, lexiconJob.Status)
	require.Equal(t, models.JobErrorClassRetryable, lexiconJob.ErrorClass)
	if lexiconJob.AvailableAt == nil || !lexiconJob.AvailableAt.After(time.Now().UTC()) {
		t.Fatalf("lexicon retry available_at = %v, want future timestamp", lexiconJob.AvailableAt)
	}
}

func TestProcessorFailsTerminalOrExhaustedJobWithoutHotLoop(t *testing.T) {
	db := testArtifactDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	_, _, err := NewOrchestrator(db, nil).DispatchTrack(ctx, projectID, "analysis-terminal", models.ArtifactTrackEnrich)
	require.NoError(t, err)
	require.NoError(t, db.Model(&models.Job{}).
		Where("job_type = ?", models.JobTypeArtifactEnrich).
		Update("max_attempts", 1).Error)

	processor := NewProcessor(db, map[models.ArtifactTrack]Handler{
		models.ArtifactTrackEnrich: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			return HandlerResult{}, errors.New("temporary provider down")
		}),
	})
	processor.processAvailable(ctx)

	var run models.ArtifactRun
	require.NoError(t, db.First(&run, "track = ?", models.ArtifactTrackEnrich).Error)
	require.Equal(t, models.ArtifactRunStatusFailed, run.Status)
	var job models.Job
	require.NoError(t, db.First(&job, "id = ?", *run.JobID).Error)
	require.Equal(t, models.JobStatusFailed, job.Status)
	require.Equal(t, models.JobErrorClassRetryable, job.ErrorClass)
}

func TestProcessorClaimsInteractiveBeforeOlderBatch(t *testing.T) {
	db := testArtifactDB(t)
	ctx := context.Background()
	batchProject := uuid.New()
	interactiveProject := uuid.New()
	_, _, err := NewOrchestrator(db, nil).DispatchTrackWithLane(ctx, batchProject, "analysis-batch", models.ArtifactTrackEnrich, models.JobQueueLaneBatch)
	require.NoError(t, err)
	_, _, err = NewOrchestrator(db, nil).DispatchTrackWithLane(ctx, interactiveProject, "analysis-interactive", models.ArtifactTrackEnrich, models.JobQueueLaneInteractive)
	require.NoError(t, err)
	require.NoError(t, db.Model(&models.Job{}).
		Where("project_id = ?", batchProject).
		Update("created_at", time.Now().UTC().Add(-time.Hour)).Error)

	job, ok, err := NewProcessor(db, nil).claimNextJob(ctx)
	require.NoError(t, err)
	require.True(t, ok)
	require.Equal(t, interactiveProject, job.ProjectID)
	require.Equal(t, models.JobQueueLaneInteractive, job.QueueLane)
}

func TestProcessorDefersProfileUntilLexiconSucceeded(t *testing.T) {
	db := testArtifactDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	_, err := NewOrchestrator(db, nil).Dispatch(ctx, projectID, "analysis-deps")
	require.NoError(t, err)
	old := time.Now().UTC().Add(-time.Hour)
	require.NoError(t, db.Model(&models.Job{}).
		Where("job_type = ?", models.JobTypeArtifactProfile).
		Update("created_at", old).Error)

	var calls []models.ArtifactTrack
	processor := NewProcessor(db, map[models.ArtifactTrack]Handler{
		models.ArtifactTrackEnrich: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			calls = append(calls, models.ArtifactTrackEnrich)
			return HandlerResult{Status: models.ArtifactRunStatusSucceeded}, nil
		}),
		models.ArtifactTrackLexicon: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			calls = append(calls, models.ArtifactTrackLexicon)
			return HandlerResult{Status: models.ArtifactRunStatusSucceeded}, nil
		}),
		models.ArtifactTrackProfile: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			calls = append(calls, models.ArtifactTrackProfile)
			return HandlerResult{Status: models.ArtifactRunStatusSucceeded}, nil
		}),
		models.ArtifactTrackDiagram: StubHandler(models.ArtifactTrackDiagram),
	})
	processor.processAvailable(ctx)

	profileIndex := -1
	lexiconIndex := -1
	for i, call := range calls {
		switch call {
		case models.ArtifactTrackProfile:
			profileIndex = i
		case models.ArtifactTrackLexicon:
			lexiconIndex = i
		}
	}
	if profileIndex < 0 || lexiconIndex < 0 {
		t.Fatalf("missing expected calls: %#v", calls)
	}
	if profileIndex < lexiconIndex {
		t.Fatalf("profile ran before lexicon: %#v", calls)
	}
}

func TestProcessorAllowsProfileWhenEnrichFailedButLexiconSucceeded(t *testing.T) {
	db := testArtifactDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	_, err := NewOrchestrator(db, nil).Dispatch(ctx, projectID, "analysis-enrich-failed")
	require.NoError(t, err)
	require.NoError(t, db.Model(&models.ArtifactRun{}).
		Where("track = ?", models.ArtifactTrackEnrich).
		Updates(map[string]any{
			"status":        models.ArtifactRunStatusFailed,
			"error_message": "embedding provider timed out",
		}).Error)
	require.NoError(t, db.Model(&models.Job{}).
		Where("job_type = ?", models.JobTypeArtifactEnrich).
		Updates(map[string]any{
			"status":        models.JobStatusFailed,
			"error_message": "embedding provider timed out",
		}).Error)

	processor := NewProcessor(db, map[models.ArtifactTrack]Handler{
		models.ArtifactTrackLexicon: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			return HandlerResult{Status: models.ArtifactRunStatusSucceeded}, nil
		}),
		models.ArtifactTrackProfile: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			return HandlerResult{Status: models.ArtifactRunStatusSucceeded}, nil
		}),
		models.ArtifactTrackDiagram: StubHandler(models.ArtifactTrackDiagram),
	})
	processor.processAvailable(ctx)

	var profile models.ArtifactRun
	require.NoError(t, db.First(&profile, "track = ?", models.ArtifactTrackProfile).Error)
	require.Equal(t, models.ArtifactRunStatusSucceeded, profile.Status)
	require.Equal(t, "", profile.ErrorMessage)
	var enrich models.ArtifactRun
	require.NoError(t, db.First(&enrich, "track = ?", models.ArtifactTrackEnrich).Error)
	require.Equal(t, models.ArtifactRunStatusFailed, enrich.Status)
}

func TestProcessorTimeoutRequeuesRunAndJobWithBackoff(t *testing.T) {
	db := testArtifactDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	_, _, err := NewOrchestrator(db, nil).DispatchTrack(ctx, projectID, "analysis-timeout", models.ArtifactTrackEnrich)
	require.NoError(t, err)

	processor := NewProcessor(db, map[models.ArtifactTrack]Handler{
		models.ArtifactTrackEnrich: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			<-ctx.Done()
			return HandlerResult{}, ctx.Err()
		}),
	}).WithOptions(ProcessorOptions{
		TrackTimeouts: map[models.ArtifactTrack]time.Duration{models.ArtifactTrackEnrich: 10 * time.Millisecond},
	})
	processor.processAvailable(ctx)

	var run models.ArtifactRun
	require.NoError(t, db.First(&run, "track = ?", models.ArtifactTrackEnrich).Error)
	require.Equal(t, models.ArtifactRunStatusPending, run.Status)
	require.Equal(t, 1, run.Attempt)
	var job models.Job
	require.NoError(t, db.First(&job, "id = ?", *run.JobID).Error)
	require.Equal(t, models.JobStatusPending, job.Status)
	require.Equal(t, 1, job.Attempts)
	if job.AvailableAt == nil || !job.AvailableAt.After(time.Now().UTC()) {
		t.Fatalf("retry available_at = %v, want future timestamp", job.AvailableAt)
	}
	_, ok, err := processor.claimNextJob(ctx)
	require.NoError(t, err)
	require.False(t, ok)
}

func TestProcessorReconcilesRunningRunWithPendingJob(t *testing.T) {
	db := testArtifactDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	_, _, err := NewOrchestrator(db, nil).DispatchTrack(ctx, projectID, "analysis-split", models.ArtifactTrackLexicon)
	require.NoError(t, err)
	require.NoError(t, db.Model(&models.ArtifactRun{}).Where("track = ?", models.ArtifactTrackLexicon).Update("status", models.ArtifactRunStatusRunning).Error)
	require.NoError(t, db.Model(&models.Job{}).Where("job_type = ?", models.JobTypeArtifactLexicon).Updates(map[string]any{
		"status":   models.JobStatusPending,
		"attempts": 1,
	}).Error)

	recovered, err := NewProcessor(db, nil).RecoverStale(ctx)
	require.NoError(t, err)
	require.Equal(t, 1, recovered)

	var run models.ArtifactRun
	require.NoError(t, db.First(&run, "track = ?", models.ArtifactTrackLexicon).Error)
	require.Equal(t, models.ArtifactRunStatusPending, run.Status)
	require.Equal(t, 1, run.Attempt)
}

func TestProcessorReconcilesProfileWhenDependencyAlreadyFailed(t *testing.T) {
	db := testArtifactDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	_, err := NewOrchestrator(db, nil).Dispatch(ctx, projectID, "analysis-existing-failure")
	require.NoError(t, err)
	require.NoError(t, db.Model(&models.ArtifactRun{}).
		Where("track = ?", models.ArtifactTrackLexicon).
		Updates(map[string]any{
			"status":        models.ArtifactRunStatusFailed,
			"error_message": "lexicon quota exceeded",
		}).Error)
	require.NoError(t, db.Model(&models.Job{}).
		Where("job_type = ?", models.JobTypeArtifactLexicon).
		Updates(map[string]any{
			"status":        models.JobStatusFailed,
			"error_message": "lexicon quota exceeded",
		}).Error)

	recovered, err := NewProcessor(db, nil).RecoverStale(ctx)
	require.NoError(t, err)
	require.Equal(t, 1, recovered)

	var run models.ArtifactRun
	require.NoError(t, db.First(&run, "track = ?", models.ArtifactTrackProfile).Error)
	require.Equal(t, models.ArtifactRunStatusFailed, run.Status)
	if !strings.Contains(run.ErrorMessage, "required artifact dependency lexicon failed") ||
		!strings.Contains(run.ErrorMessage, "lexicon quota exceeded") {
		t.Fatalf("unexpected profile error: %s", run.ErrorMessage)
	}
	var job models.Job
	require.NoError(t, db.First(&job, "id = ?", *run.JobID).Error)
	require.Equal(t, models.JobStatusFailed, job.Status)
	if !strings.Contains(job.ErrorMessage, "lexicon quota exceeded") {
		t.Fatalf("unexpected job error: %s", job.ErrorMessage)
	}
}

func TestProcessorWorkerPoolAvoidsHeadOfLineBlocking(t *testing.T) {
	db := testArtifactDB(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	projectID := uuid.New()
	_, err := NewOrchestrator(db, nil).Dispatch(ctx, projectID, "analysis-pool")
	require.NoError(t, err)

	lexiconStarted := make(chan struct{})
	diagramDone := make(chan struct{})
	processor := NewProcessor(db, map[models.ArtifactTrack]Handler{
		models.ArtifactTrackEnrich: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			return HandlerResult{Status: models.ArtifactRunStatusSucceeded}, nil
		}),
		models.ArtifactTrackLexicon: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			close(lexiconStarted)
			<-ctx.Done()
			return HandlerResult{}, ctx.Err()
		}),
		models.ArtifactTrackProfile: StubHandler(models.ArtifactTrackProfile),
		models.ArtifactTrackDiagram: HandlerFunc(func(ctx context.Context, run models.ArtifactRun) (HandlerResult, error) {
			close(diagramDone)
			return HandlerResult{Status: models.ArtifactRunStatusSucceeded}, nil
		}),
	}).WithOptions(ProcessorOptions{
		MaxWorkers:        2,
		PollInterval:      10 * time.Millisecond,
		HeartbeatInterval: time.Hour,
		RecoveryInterval:  time.Hour,
		TrackTimeouts:     map[models.ArtifactTrack]time.Duration{models.ArtifactTrackLexicon: time.Hour},
	})
	processor.Start(ctx)

	select {
	case <-lexiconStarted:
	case <-time.After(time.Second):
		t.Fatal("lexicon job did not start")
	}
	select {
	case <-diagramDone:
	case <-time.After(time.Second):
		t.Fatal("diagram job was blocked behind lexicon")
	}
}

func TestConclusionMemoryWriterWritesOnceWhenAllTracksSucceeded(t *testing.T) {
	db := testArtifactDB(t)
	createConclusionMemoryTestTables(t, db)
	ctx := context.Background()
	ownerID := uuid.New()
	projectID := uuid.New()
	require.NoError(t, db.Create(&models.Project{
		ID:         projectID,
		OwnerID:    ownerID,
		Name:       "Code Scalpel",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeGitURL,
		CreatedAt:  time.Now().UTC(),
		UpdatedAt:  time.Now().UTC(),
	}).Error)

	version := "analysis-conclusion"
	for _, run := range []models.ArtifactRun{
		{ID: uuid.New(), ProjectID: projectID, AnalysisVersion: version, Track: models.ArtifactTrackEnrich, Status: models.ArtifactRunStatusSucceeded, ArtifactMeta: `{"embedded_count":42,"page_count":3}`},
		{ID: uuid.New(), ProjectID: projectID, AnalysisVersion: version, Track: models.ArtifactTrackLexicon, Status: models.ArtifactRunStatusSucceeded, LexiconTermCount: 12, ArtifactMeta: `{"term_count":12,"concept_count":7,"symbol_count":5}`},
		{ID: uuid.New(), ProjectID: projectID, AnalysisVersion: version, Track: models.ArtifactTrackProfile, Status: models.ArtifactRunStatusSucceeded, ArtifactMeta: `{}`},
		{ID: uuid.New(), ProjectID: projectID, AnalysisVersion: version, Track: models.ArtifactTrackDiagram, Status: models.ArtifactRunStatusSucceeded, ArtifactMeta: `{}`},
	} {
		require.NoError(t, db.Create(&run).Error)
	}

	writer := NewConclusionMemoryWriter(db, memstore.NewStore(db, nil))
	wrote, err := writer.WriteIfComplete(ctx, projectID, version)
	require.NoError(t, err)
	require.True(t, wrote)
	wrote, err = writer.WriteIfComplete(ctx, projectID, version)
	require.NoError(t, err)
	require.False(t, wrote)

	var memories []models.Memory
	require.NoError(t, db.Find(&memories).Error)
	require.Len(t, memories, 1)
	if memories[0].Scope != string(memstore.ScopeProject) || memories[0].Kind != string(memstore.KindConclusion) || memories[0].Source != string(memstore.SourceAuto) {
		t.Fatalf("unexpected memory row: %+v", memories[0])
	}
	if !strings.Contains(memories[0].Content, "lexicon") || !strings.Contains(memories[0].Content, "concept_count=7") || !strings.Contains(memories[0].Content, "embedded_count=42") {
		t.Fatalf("conclusion content missing counts:\n%s", memories[0].Content)
	}
}

func createConclusionMemoryTestTables(t *testing.T, db *gorm.DB) {
	t.Helper()
	require.NoError(t, db.Exec(`
		CREATE TABLE projects (
			id text PRIMARY KEY,
			owner_id text NOT NULL,
			name text NOT NULL,
			description text,
			visibility text NOT NULL,
			source_type text NOT NULL,
			source_url text,
			language text,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)
	`).Error)
	require.NoError(t, db.Exec(`
		CREATE TABLE memories (
			id text PRIMARY KEY,
			scope text NOT NULL,
			owner_id text NOT NULL,
			project_id text,
			kind text NOT NULL,
			title text NOT NULL,
			content text NOT NULL,
			source text NOT NULL DEFAULT 'auto',
			embedding vector,
			meta text NOT NULL DEFAULT '{}',
			last_used_at datetime NOT NULL,
			use_count integer NOT NULL DEFAULT 0,
			created_at datetime,
			updated_at datetime
		)
	`).Error)
}

func TestEnrichmentHandlerBatchesEmbeddingsAndWrites(t *testing.T) {
	graph := &fakeEmbeddingGraph{
		pages: [][]EmbeddingCandidate{
			{
				{ID: "a", Text: "Function A"},
				{ID: "b", Text: "Function B"},
				{ID: "c", Text: "Function C"},
			},
		},
	}
	provider := &fakeEmbeddingProvider{}
	handler := NewEnrichmentHandler(graph, provider, 1)
	handler.embedBatch = 2
	handler.pageSize = 3

	result, err := handler.Handle(context.Background(), models.ArtifactRun{
		ProjectID:       uuid.New(),
		AnalysisVersion: "analysis-3",
		Track:           models.ArtifactTrackEnrich,
		Status:          models.ArtifactRunStatusPending,
	})
	require.NoError(t, err)
	require.Equal(t, models.ArtifactRunStatusSucceeded, result.Status)
	require.Equal(t, 2, provider.calls)
	require.Len(t, graph.writes, 2)
	require.Equal(t, 3, graph.totalWritten())
}

func TestEnrichmentHandlerSucceedsPartialWhenCandidateBudgetExhausted(t *testing.T) {
	graph := &fakeEmbeddingGraph{
		pages: [][]EmbeddingCandidate{
			{
				{ID: "a", Text: "Function A"},
				{ID: "b", Text: "Function B"},
				{ID: "c", Text: "Function C"},
				{ID: "d", Text: "Function D"},
				{ID: "e", Text: "Function E"},
			},
		},
	}
	provider := &fakeEmbeddingProvider{}
	handler := NewEnrichmentHandler(graph, provider, 1)
	handler.embedBatch = 2
	handler.pageSize = 5
	handler.maxCandidates = 3

	result, err := handler.Handle(context.Background(), models.ArtifactRun{
		ProjectID:       uuid.New(),
		AnalysisVersion: "analysis-budget",
		Track:           models.ArtifactTrackEnrich,
		Status:          models.ArtifactRunStatusPending,
	})
	require.NoError(t, err)
	require.Equal(t, models.ArtifactRunStatusSucceeded, result.Status)
	require.Equal(t, 2, provider.calls)
	require.Equal(t, 3, graph.totalWritten())
	require.Equal(t, true, result.Meta["partial"])
	require.Equal(t, true, result.Meta["degraded"])
	require.Equal(t, "deep_partial", result.Meta["fidelity"])
	require.Equal(t, "candidate_budget_exhausted", result.Meta["reason"])
}

func TestEnrichmentHandlerDegradesWhenProviderUnavailable(t *testing.T) {
	graph := &fakeEmbeddingGraph{}
	provider := &fakeEmbeddingProvider{unavailable: true}
	handler := NewEnrichmentHandler(graph, provider, 1)

	result, err := handler.Handle(context.Background(), models.ArtifactRun{
		ProjectID:       uuid.New(),
		AnalysisVersion: "analysis-no-provider",
		Track:           models.ArtifactTrackEnrich,
		Status:          models.ArtifactRunStatusPending,
	})
	require.NoError(t, err)
	require.Equal(t, models.ArtifactRunStatusSucceeded, result.Status)
	require.Equal(t, false, graph.ensureCalled)
	require.Equal(t, 0, provider.calls)
	require.Equal(t, true, result.Meta["degraded"])
	require.Equal(t, "deep_unavailable", result.Meta["fidelity"])
	require.Equal(t, "embedding_provider_unavailable", result.Meta["reason"])
}

func TestLexiconHandlerPublishesConceptAndSymbolExports(t *testing.T) {
	projectID := uuid.New()
	run := models.ArtifactRun{
		ID:              uuid.New(),
		ProjectID:       projectID,
		AnalysisVersion: "analysis-lexicon",
		Track:           models.ArtifactTrackLexicon,
		Status:          models.ArtifactRunStatusPending,
	}
	store := &fakeLexiconTermStore{
		termsByKind: map[string][]models.LexiconTerm{
			models.LexiconEntryKindConcept: {
				{
					ID:              uuid.New(),
					ProjectID:       projectID,
					AnalysisVersion: "analysis-lexicon",
					EntryKind:       models.LexiconEntryKindConcept,
					Scope:           models.LexiconScopeProject,
					ScopeRef:        "project",
					Term:            "ArtifactRun",
					Category:        models.LexiconCategoryPattern,
					Definition:      "产物轨运行登记",
					Usage:           "artifact_runs 记录产物轨状态",
					Aliases:         `[]`,
					Domain:          "artifact",
					Evidence:        `[{"source":"graph","node_id":"n1"}]`,
				},
			},
			models.LexiconEntryKindSymbol: {
				{
					ID:              uuid.New(),
					ProjectID:       projectID,
					AnalysisVersion: "analysis-lexicon",
					EntryKind:       models.LexiconEntryKindSymbol,
					Scope:           models.LexiconScopeFile,
					ScopeRef:        "pkg/artifact/handlers.go",
					Term:            "LexiconHandler",
					Definition:      "struct LexiconHandler 是 pkg/artifact/handlers.go 中的导出实现符号。",
					Aliases:         `[]`,
					Domain:          "symbol",
					Evidence:        `[{"source":"graph","file":"pkg/artifact/handlers.go","start_line":127}]`,
				},
			},
		},
	}
	publisher := &fakeSpacePublisher{}
	handler := NewLexiconHandler(lexiconEngineFunc(func(ctx context.Context, projectID uuid.UUID, analysisVersion string) (LexiconBuildResult, error) {
		return LexiconBuildResult{
			TermCount:            2,
			ConceptTermCount:     1,
			SymbolTermCount:      1,
			SymbolCandidateCount: 1,
			SymbolModuleCount:    1,
			SymbolFileCount:      1,
		}, nil
	})).WithExports(store, publisher)

	result, err := handler.Handle(context.Background(), run)
	require.NoError(t, err)
	require.Equal(t, models.ArtifactRunStatusSucceeded, result.Status)
	require.Equal(t, 2, result.LexiconTermCount)
	require.Len(t, publisher.paths, 4)
	wantPaths := map[string]bool{
		"artifacts/analysis-lexicon/lexicon/lexicon.md":  true,
		"artifacts/analysis-lexicon/lexicon/lexicon.csv": true,
		"artifacts/analysis-lexicon/lexicon/symbols.md":  true,
		"artifacts/analysis-lexicon/lexicon/symbols.csv": true,
	}
	for _, got := range publisher.paths {
		if !wantPaths[got] {
			t.Fatalf("unexpected published path %q in %#v", got, publisher.paths)
		}
	}
	files := result.Meta["files"].(map[string]any)
	if files["symbols_markdown"] == nil || files["symbols_csv"] == nil {
		t.Fatalf("symbol exports missing from meta: %#v", result.Meta)
	}
}

func TestProfileHandlerPromptIncludesProjectEvidenceAndDefaultParadigm(t *testing.T) {
	projectID := uuid.New()
	provider := &fakeTextGenerationProvider{content: "# 项目画像\n\n真实导读"}
	publisher := &fakeSpacePublisher{}
	codeContext := &fakeCodeContextProvider{source: "pkg/artifact/profile_compose.go:42\nfunc profileSectionSpecs() []sectionSpec {\n"}
	handler := NewProfileHandler(
		fakeProjectInfoLoader{project: ProjectInfo{
			ID:          projectID,
			Name:        "Code Scalpel",
			Description: "代码分析工作台",
			Language:    "Go",
			SourceURL:   "https://example.invalid/code-scalpel",
		}},
		provider,
		"fake-model",
		publisher,
	).WithProjectEvidence(fakeProjectEvidenceLoader{evidence: ProjectEvidence{
		Packages: []PackageEvidence{
			{Path: "cmd/worker", FileCount: 1, FunctionCount: 3},
			{Path: "pkg/artifact", FileCount: 4, TypeCount: 8},
			{Path: "pkg/lexicon", FileCount: 9, FunctionCount: 11},
		},
		PackageRelations: []PackageRelationEvidence{
			{Source: "cmd/worker", Target: "pkg/artifact", Count: 2, Kind: "calls"},
		},
		HotFunctions: []HotspotEvidence{
			{Name: "profileSectionSpecs", QualifiedName: "pkg/artifact.profileSectionSpecs", File: "pkg/artifact/profile_compose.go", NodeType: "Function", OutgoingCalls: 3},
		},
		// 类型关系 + 对外接口面：触发 BE1「类型关系与数据模型」与 BE4「对外接口与边界」两条件节
		// （task 202606221050），使条件出节全部命中，调用数 = len(profileSectionSpecs())。
		TypeRelations: TypeRelationsEvidence{
			Types: []TypeMemberEvidence{
				{QN: "pkg/x.Loader", Name: "Loader", Kind: "interface", Methods: []string{"Load"}},
				{QN: "pkg/x.FileLoader", Name: "FileLoader", Kind: "struct", Methods: []string{"Load"}},
			},
			Relations: []TypeRelationEdgeEvidence{
				{From: "pkg/x.FileLoader", To: "pkg/x.Loader", Kind: "implements"},
			},
		},
		InterfaceBoundary: InterfaceBoundaryEvidence{
			Interfaces: []InterfaceSurfaceEvidence{{Name: "Loader", Detail: "1 方法", File: "pkg/x/loader.go"}},
			EntryFuncs: []InterfaceSurfaceEvidence{{Name: "Run", Detail: "扇出 3", File: "cmd/worker/main.go"}},
		},
		Summary: GraphEvidenceSummary{Packages: 3, Functions: 14, Calls: 2},
	}}).WithCodeContext(codeContext)

	result, err := handler.Handle(context.Background(), models.ArtifactRun{
		ID:              uuid.New(),
		ProjectID:       projectID,
		AnalysisVersion: "analysis-profile",
		Track:           models.ArtifactTrackProfile,
		Status:          models.ArtifactRunStatusPending,
	})
	require.NoError(t, err)
	require.Equal(t, models.ArtifactRunStatusSucceeded, result.Status)

	// 切片3：分章节生成——每节一次 LLM 调用，调用数 = 章节数。
	require.Equal(t, len(profileSectionSpecs()), len(provider.requests))

	// 各节 prompt 合并后应覆盖图谱证据 + 默认范式 + 分章节约束（按节路由，分散在各请求里）。
	var allPrompts strings.Builder
	for _, r := range provider.requests {
		allPrompts.WriteString(r.UserPrompt)
		allPrompts.WriteString("\n")
	}
	combined := allPrompts.String()
	for _, want := range []string{
		"cmd/worker",
		"pkg/artifact",
		"cmd/worker -> pkg/artifact",
		"默认项目画像范式",
		"只负责其中一节",
		"全文章节大纲",
		"pkg/artifact/profile_compose.go:42",
		"[[source:path/to/file.go:123]]",
		"每个事实性段落",
	} {
		if !strings.Contains(combined, want) {
			t.Fatalf("combined section prompts missing %q", want)
		}
	}
	for _, r := range provider.requests {
		if !strings.Contains(r.UserPrompt, "可引用真实源码") || !strings.Contains(r.UserPrompt, "pkg/artifact/profile_compose.go:42") {
			t.Fatalf("section prompt missing source citation context:\n%s", r.UserPrompt)
		}
	}
	require.True(t, len(codeContext.queries) > 0)

	// 产物按 canonical 章节标题装配（前端大纲树契约）。
	for _, want := range []string{"# Code Scalpel — 项目深度画像", "## 架构总览", "## 模块耦合、复杂度与维护风险"} {
		if !strings.Contains(publisher.lastMarkdown, want) {
			t.Fatalf("assembled profile missing %q:\n%s", want, publisher.lastMarkdown)
		}
	}

	meta := result.Meta["evidence"].(map[string]any)
	require.Equal(t, 3, meta["package_count"])
	gen := result.Meta["generation"].(map[string]any)
	require.Equal(t, "sectioned", gen["mode"])
}

func TestProfileHandlerFailsClosedOnZeroEvidence(t *testing.T) {
	projectID := uuid.New()
	provider := &fakeTextGenerationProvider{content: "# 项目画像\n\n不应生成"}
	handler := NewProfileHandler(
		fakeProjectInfoLoader{project: ProjectInfo{ID: projectID, Name: "Empty"}},
		provider,
		"fake-model",
		&fakeSpacePublisher{},
	).WithProjectEvidence(fakeProjectEvidenceLoader{})

	_, err := handler.Handle(context.Background(), models.ArtifactRun{
		ID:              uuid.New(),
		ProjectID:       projectID,
		AnalysisVersion: "analysis-empty",
		Track:           models.ArtifactTrackProfile,
		Status:          models.ArtifactRunStatusPending,
	})
	if err == nil || !strings.Contains(err.Error(), "zero graph evidence") {
		t.Fatalf("expected zero evidence error, got %v", err)
	}
	if len(provider.requests) != 0 {
		t.Fatalf("provider should not be called on zero evidence")
	}
}

func TestDiagramHandlerInjectsEvidenceAndSpecifiedParadigm(t *testing.T) {
	projectID := uuid.New()
	paradigmID := uuid.New().String()
	provider := &fakeTextGenerationProvider{content: "```mermaid\nflowchart TD\n  A[pkg/artifact] --> B[pkg/lexicon]\n```"}
	handler := NewDiagramHandler(
		fakeProjectInfoLoader{project: ProjectInfo{
			ID:          projectID,
			Name:        "Code Scalpel",
			Description: "代码分析工作台",
			Language:    "Go",
		}},
		provider,
		"fake-model",
		&fakeSpacePublisher{},
		&fakeDiagramPublisher{},
	).WithProjectEvidence(fakeProjectEvidenceLoader{evidence: ProjectEvidence{
		Packages: []PackageEvidence{
			{Path: "pkg/artifact", FileCount: 4},
			{Path: "pkg/lexicon", FileCount: 9},
		},
		CrossPackageCalls: []PackageRelationEvidence{
			{Source: "pkg/artifact", Target: "pkg/lexicon", Count: 5, Kind: "calls"},
		},
		Summary: GraphEvidenceSummary{Packages: 2, Calls: 5},
	}}).WithParadigmLoader(fakeParadigmLoader{
		diagram: ArtifactParadigm{ID: paradigmID, Title: "架构总览范式 v1", Body: "必须按层分组，并标出跨包调用。"},
	})

	result, err := handler.Handle(context.Background(), models.ArtifactRun{
		ID:              uuid.New(),
		ProjectID:       projectID,
		AnalysisVersion: "analysis-diagram",
		Track:           models.ArtifactTrackDiagram,
		Status:          models.ArtifactRunStatusPending,
		ArtifactMeta:    `{"diagram_paradigm_version_id":"` + paradigmID + `"}`,
	})
	require.NoError(t, err)
	require.Equal(t, models.ArtifactRunStatusSucceeded, result.Status)
	if len(provider.requests) != 1 {
		t.Fatalf("expected one generation request, got %d", len(provider.requests))
	}
	prompt := provider.requests[0].UserPrompt
	for _, want := range []string{"确定性图谱证据", "pkg/artifact", "pkg/artifact -> pkg/lexicon", "图示范式", "必须按层分组"} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("diagram prompt missing %q:\n%s", want, prompt)
		}
	}
	paradigm := result.Meta["paradigm"].(map[string]any)
	require.Equal(t, paradigmID, paradigm["id"])
}

func TestDiagramHandlerAllowsNonPackageGraphEvidence(t *testing.T) {
	projectID := uuid.New()
	provider := &fakeTextGenerationProvider{content: "flowchart TD\n  A[doom_main] --> B[render_loop]"}
	handler := NewDiagramHandler(
		fakeProjectInfoLoader{project: ProjectInfo{
			ID:       projectID,
			Name:     "id-Software/DOOM",
			Language: "cpp",
		}},
		provider,
		"fake-model",
		&fakeSpacePublisher{},
		&fakeDiagramPublisher{},
	).WithProjectEvidence(fakeProjectEvidenceLoader{evidence: ProjectEvidence{
		Summary: GraphEvidenceSummary{Functions: 128, Methods: 0},
		HotFunctions: []HotspotEvidence{
			{Name: "D_DoomMain", QualifiedName: "D_DoomMain", File: "linuxdoom-1.10/d_main.c", OutgoingCalls: 12},
		},
		Complexity: []ComplexityEvidence{
			{Name: "G_Ticker", File: "linuxdoom-1.10/g_game.c", StartLine: 719, Complexity: 18},
		},
	}})

	result, err := handler.Handle(context.Background(), models.ArtifactRun{
		ID:              uuid.New(),
		ProjectID:       projectID,
		AnalysisVersion: "analysis-doom",
		Track:           models.ArtifactTrackDiagram,
		Status:          models.ArtifactRunStatusPending,
	})

	require.NoError(t, err)
	require.Equal(t, models.ArtifactRunStatusSucceeded, result.Status)
	require.Len(t, provider.requests, 1)
	prompt := provider.requests[0].UserPrompt
	for _, want := range []string{"functions=128", "D_DoomMain", "G_Ticker"} {
		if !strings.Contains(prompt, want) {
			t.Fatalf("diagram prompt missing %q:\n%s", want, prompt)
		}
	}
	meta := result.Meta["evidence"].(map[string]any)
	require.Equal(t, 0, meta["package_count"])
	require.Equal(t, "GetProjectInsights", meta["grounding_primary_fact_api"])
}

type fakeEmbeddingGraph struct {
	pages        [][]EmbeddingCandidate
	ensureCalled bool
	writes       []map[string][]float32
}

func (g *fakeEmbeddingGraph) EnsureVectorIndex(ctx context.Context, dimensions int) error {
	g.ensureCalled = true
	return nil
}

func (g *fakeEmbeddingGraph) ListEmbeddingCandidates(ctx context.Context, projectID string, afterID string, limit int) ([]EmbeddingCandidate, error) {
	if len(g.pages) == 0 {
		return nil, nil
	}
	page := g.pages[0]
	if limit > 0 && len(page) > limit {
		g.pages[0] = page[limit:]
		page = page[:limit]
	} else {
		g.pages = g.pages[1:]
	}
	return page, nil
}

func (g *fakeEmbeddingGraph) WriteEmbeddings(ctx context.Context, projectID string, embeddings map[string][]float32) error {
	copied := make(map[string][]float32, len(embeddings))
	for id, vector := range embeddings {
		copied[id] = append([]float32(nil), vector...)
	}
	g.writes = append(g.writes, copied)
	return nil
}

func (g *fakeEmbeddingGraph) totalWritten() int {
	total := 0
	for _, batch := range g.writes {
		total += len(batch)
	}
	return total
}

type fakeEmbeddingProvider struct {
	calls       int
	unavailable bool
}

func (p *fakeEmbeddingProvider) Name() string    { return "fake" }
func (p *fakeEmbeddingProvider) Available() bool { return !p.unavailable }
func (p *fakeEmbeddingProvider) Dimensions() int { return 3 }

func (p *fakeEmbeddingProvider) Embed(ctx context.Context, texts []string) ([][]float32, error) {
	p.calls++
	vectors := make([][]float32, len(texts))
	for i := range texts {
		vectors[i] = []float32{float32(i), 1, 2}
	}
	return vectors, nil
}

var _ generation.EmbeddingProvider = (*fakeEmbeddingProvider)(nil)

type fakeProjectInfoLoader struct {
	project ProjectInfo
	err     error
}

func (l fakeProjectInfoLoader) LoadProjectInfo(ctx context.Context, projectID uuid.UUID) (ProjectInfo, error) {
	if l.err != nil {
		return ProjectInfo{}, l.err
	}
	project := l.project
	if project.ID == uuid.Nil {
		project.ID = projectID
	}
	return project, nil
}

type fakeProjectStructureLoader struct {
	structure ProjectStructure
	err       error
}

func (l fakeProjectStructureLoader) LoadProjectStructure(ctx context.Context, projectID uuid.UUID) (ProjectStructure, error) {
	if l.err != nil {
		return ProjectStructure{}, l.err
	}
	return l.structure, nil
}

type fakeProjectEvidenceLoader struct {
	evidence ProjectEvidence
	err      error
}

func (l fakeProjectEvidenceLoader) LoadProjectEvidence(ctx context.Context, projectID uuid.UUID) (ProjectEvidence, error) {
	if l.err != nil {
		return ProjectEvidence{}, l.err
	}
	return l.evidence, nil
}

type fakeParadigmLoader struct {
	writing ArtifactParadigm
	diagram ArtifactParadigm
	err     error
}

func (l fakeParadigmLoader) LoadWritingParadigm(ctx context.Context, projectID uuid.UUID, ref string) (ArtifactParadigm, error) {
	if l.err != nil {
		return ArtifactParadigm{}, l.err
	}
	p := l.writing
	if p.ID == "" {
		p.ID = ref
	}
	return p, nil
}

func (l fakeParadigmLoader) LoadDiagramParadigm(ctx context.Context, projectID uuid.UUID, ref string, engine string) (ArtifactParadigm, error) {
	if l.err != nil {
		return ArtifactParadigm{}, l.err
	}
	p := l.diagram
	if p.ID == "" {
		p.ID = ref
	}
	return p, nil
}

type fakeTextGenerationProvider struct {
	content  string
	mu       sync.Mutex
	requests []TextGenerationRequest
}

func (p *fakeTextGenerationProvider) Name() string    { return "fake-text" }
func (p *fakeTextGenerationProvider) Available() bool { return true }
func (p *fakeTextGenerationProvider) Complete(ctx context.Context, req TextGenerationRequest) (TextGenerationResult, error) {
	// 线程安全：分章节 composer 会并发调用 Complete。
	p.mu.Lock()
	p.requests = append(p.requests, req)
	p.mu.Unlock()
	return TextGenerationResult{Content: p.content}, nil
}

type fakeCodeContextProvider struct {
	source  string
	queries []string
}

func (p *fakeCodeContextProvider) RetrieveSourceContext(ctx context.Context, projectID string, queries []string) (string, error) {
	p.queries = append([]string(nil), queries...)
	return p.source, nil
}

type fakeLexiconTermStore struct {
	termsByKind map[string][]models.LexiconTerm
}

func (s *fakeLexiconTermStore) ListAllTerms(ctx context.Context, projectID uuid.UUID, analysisVersion string) ([]models.LexiconTerm, error) {
	out := []models.LexiconTerm{}
	for _, terms := range s.termsByKind {
		out = append(out, terms...)
	}
	return out, nil
}

func (s *fakeLexiconTermStore) ListAllTermsByKind(ctx context.Context, projectID uuid.UUID, analysisVersion string, entryKind string) ([]models.LexiconTerm, error) {
	return append([]models.LexiconTerm(nil), s.termsByKind[entryKind]...), nil
}

type fakeSpacePublisher struct {
	paths        []string
	lastMarkdown string
}

func (p *fakeSpacePublisher) PublishMarkdown(ctx context.Context, projectID uuid.UUID, filePath string, content string, metadata map[string]any) (PublishedFile, error) {
	p.paths = append(p.paths, filePath)
	p.lastMarkdown = content
	return PublishedFile{ID: uuid.New(), Path: filePath, MimeType: "text/markdown", Size: int64(len(content))}, nil
}

func (p *fakeSpacePublisher) UploadFile(ctx context.Context, projectID uuid.UUID, filePath string, data []byte, mimeType string, metadata map[string]any) (PublishedFile, error) {
	p.paths = append(p.paths, filePath)
	return PublishedFile{ID: uuid.New(), Path: filePath, MimeType: mimeType, Size: int64(len(data))}, nil
}

type fakeDiagramPublisher struct {
	sources []string
}

func (p *fakeDiagramPublisher) PublishDiagram(ctx context.Context, projectID uuid.UUID, name string, description string, engine string, source string, tags []string) (DiagramAsset, error) {
	p.sources = append(p.sources, source)
	return DiagramAsset{ID: uuid.New(), Version: uuid.New(), Name: name, Engine: engine}, nil
}
