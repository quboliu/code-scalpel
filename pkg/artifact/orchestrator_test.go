package artifact

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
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
	require.NoError(t, db.Exec(`
		CREATE TABLE jobs (
			id text PRIMARY KEY,
			project_id text NOT NULL,
			status text NOT NULL,
			job_type text NOT NULL,
			priority integer NOT NULL DEFAULT 5,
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
		models.ArtifactTrackReadme:  StubHandler(models.ArtifactTrackReadme),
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
	require.Equal(t, models.ArtifactRunStatusFailed, runs[models.ArtifactTrackLexicon].Status)
	require.Equal(t, models.ArtifactRunStatusSkipped, runs[models.ArtifactTrackReadme].Status)
	require.Equal(t, models.ArtifactRunStatusSkipped, runs[models.ArtifactTrackDiagram].Status)
	require.Equal(t, 3, runs[models.ArtifactTrackLexicon].Attempt)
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
	g.pages = g.pages[1:]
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
	calls int
}

func (p *fakeEmbeddingProvider) Name() string    { return "fake" }
func (p *fakeEmbeddingProvider) Available() bool { return true }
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
