package lexicon

import (
	"context"
	"errors"
	"reflect"
	"strings"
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

func (testRequire) GreaterOrEqual(t *testing.T, got, want int) {
	t.Helper()
	if got < want {
		t.Fatalf("expected %d >= %d", got, want)
	}
}

func testLexiconDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.Exec(`
		CREATE TABLE project_space_items (
			id text PRIMARY KEY,
			project_id text NOT NULL,
			path text NOT NULL,
			name text NOT NULL,
			current_revision_id text,
			deleted_at datetime
		)
	`).Error)
	require.NoError(t, db.Exec(`
		CREATE TABLE project_space_revisions (
			id text PRIMARY KEY,
			item_id text NOT NULL,
			project_id text NOT NULL,
			content_text text,
			deleted_at datetime
		)
	`).Error)
	require.NoError(t, db.Exec(`
		CREATE TABLE lexicon_terms (
			id text PRIMARY KEY,
			project_id text NOT NULL,
			analysis_version text NOT NULL,
			scope text NOT NULL,
			scope_ref text NOT NULL,
			term text NOT NULL,
			definition text NOT NULL,
			aliases text NOT NULL DEFAULT '[]',
			domain text,
			evidence text NOT NULL DEFAULT '[]',
			candidate_count integer NOT NULL DEFAULT 0,
			first_seen_version text NOT NULL,
			last_seen_version text NOT NULL,
			created_at datetime,
			updated_at datetime
		)
	`).Error)
	require.NoError(t, db.Exec(`CREATE UNIQUE INDEX uq_lexicon_terms_stable ON lexicon_terms(project_id, scope, scope_ref, term)`).Error)
	return db
}

func TestExtractorIsDeterministic(t *testing.T) {
	db := testLexiconDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	itemID := uuid.New()
	revisionID := uuid.New()
	require.NoError(t, db.Exec(
		`INSERT INTO project_space_revisions(id, item_id, project_id, content_text) VALUES (?, ?, ?, ?)`,
		revisionID, itemID, projectID, "CodeScalpel GraphRAG GraphRAG artifact_runs package readme",
	).Error)
	require.NoError(t, db.Exec(
		`INSERT INTO project_space_items(id, project_id, path, name, current_revision_id) VALUES (?, ?, ?, ?, ?)`,
		itemID, projectID, "README.md", "README.md", revisionID,
	).Error)

	graph := fakeGraphReader{candidates: []Candidate{
		{Term: "ZetaService", Scope: models.LexiconScopeModule, ScopeRef: "pkg/z", Kind: "class", Frequency: 1},
		{Term: "AlphaService", Scope: models.LexiconScopeModule, ScopeRef: "pkg/a", Kind: "class", Frequency: 1},
	}, nodeCount: 2}
	first, err := NewExtractor(db, graph).Extract(ctx, projectID)
	require.NoError(t, err)
	second, err := NewExtractor(db, graph).Extract(ctx, projectID)
	require.NoError(t, err)
	require.Equal(t, first, second)
	require.GreaterOrEqual(t, len(first), 3)
	require.Equal(t, "pkg/a", first[0].ScopeRef)
	require.Equal(t, "AlphaService", first[0].Term)
}

func TestEngineBuildFailsWhenGraphIsNotConfigured(t *testing.T) {
	db := testLexiconDB(t)
	_, err := NewEngine(db, nil, fakeCompletionProvider{}, "fake-model").Build(context.Background(), uuid.New(), "v1")
	if err == nil {
		t.Fatal("expected nil graph to fail, got nil")
	}
	if !strings.Contains(err.Error(), "lexicon graph is not configured") {
		t.Fatalf("expected graph configuration error, got %v", err)
	}
}

func TestEngineBuildPropagatesGraphAvailabilityError(t *testing.T) {
	db := testLexiconDB(t)
	graphErr := errors.New("neo4j unavailable")
	_, err := NewEngine(db, fakeGraphReader{countErr: graphErr}, fakeCompletionProvider{}, "fake-model").Build(context.Background(), uuid.New(), "v1")
	if !errors.Is(err, graphErr) {
		t.Fatalf("expected graph availability error, got %v", err)
	}
}

func TestEngineBuildFailsWhenNonEmptyGraphYieldsZeroCandidates(t *testing.T) {
	db := testLexiconDB(t)
	_, err := NewEngine(db, fakeGraphReader{nodeCount: 79441}, fakeCompletionProvider{}, "fake-model").Build(context.Background(), uuid.New(), "v1")
	if err == nil {
		t.Fatal("expected non-empty graph with zero candidates to fail, got nil")
	}
	if !strings.Contains(err.Error(), "graph_nodes=79441") || !strings.Contains(err.Error(), "candidates=0") {
		t.Fatalf("expected diagnostic counts in error, got %v", err)
	}
}

func TestEngineBuildAllowsEmptyGraphEmptyLexicon(t *testing.T) {
	db := testLexiconDB(t)
	result, err := NewEngine(db, fakeGraphReader{nodeCount: 0}, fakeCompletionProvider{}, "fake-model").Build(context.Background(), uuid.New(), "v1")
	require.NoError(t, err)
	require.Equal(t, 0, result.CandidateCount)
	require.Equal(t, 0, result.TermCount)
}

func TestStoreUpsertTermsDifferentially(t *testing.T) {
	db := testLexiconDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	store := NewStore(db)

	written, err := store.UpsertTerms(ctx, projectID, "v1", []NormalizedTerm{
		{
			Term:           "ArtifactRun",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Definition:     "旧定义",
			Aliases:        []string{"artifact run"},
			Domain:         "pipeline",
			Evidence:       []Evidence{{Source: "graph", NodeID: "n1"}},
			CandidateCount: 1,
		},
	})
	require.NoError(t, err)
	require.Equal(t, 1, written)

	written, err = store.UpsertTerms(ctx, projectID, "v2", []NormalizedTerm{
		{
			Term:           "ArtifactRun",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Definition:     "更新后的定义",
			Aliases:        []string{"run"},
			Domain:         "pipeline",
			Evidence:       []Evidence{{Source: "graph", NodeID: "n2"}},
			CandidateCount: 2,
		},
		{
			Term:           "LexiconTerm",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Definition:     "术语册结构化行",
			Domain:         "lexicon",
			Evidence:       []Evidence{{Source: "graph", NodeID: "n3"}},
			CandidateCount: 1,
		},
	})
	require.NoError(t, err)
	require.Equal(t, 2, written)

	var count int64
	require.NoError(t, db.Model(&models.LexiconTerm{}).Count(&count).Error)
	require.Equal(t, int64(2), count)

	var term models.LexiconTerm
	require.NoError(t, db.Where("project_id = ? AND term = ?", projectID, "ArtifactRun").First(&term).Error)
	require.Equal(t, "更新后的定义", term.Definition)
	require.Equal(t, "v1", term.FirstSeenVersion)
	require.Equal(t, "v2", term.LastSeenVersion)
}

func TestNormalizerUsesProviderBucketResponse(t *testing.T) {
	provider := fakeCompletionProvider{content: `{"terms":[{"term":"ArtifactRun","scope":"project","scope_ref":"project","definition":"产物轨运行登记","aliases":["artifact run"],"domain":"pipeline","candidate_count":1,"evidence":[{"source":"graph","node_id":"n1"}]}]}`}
	terms, buckets, err := NewNormalizer(provider, "fake-model").Normalize(context.Background(), []Candidate{
		{Term: "ArtifactRun", Scope: models.LexiconScopeProject, ScopeRef: "project", Frequency: 1},
	})
	require.NoError(t, err)
	require.Equal(t, 1, buckets)
	require.Len(t, terms, 1)
	require.Equal(t, "ArtifactRun", terms[0].Term)
	require.Equal(t, "pipeline", terms[0].Domain)
}

type fakeGraphReader struct {
	candidates []Candidate
	nodeCount  int
	countErr   error
	listErr    error
}

func (f fakeGraphReader) ListSymbolCandidates(ctx context.Context, projectID uuid.UUID, limit int) ([]Candidate, error) {
	if f.listErr != nil {
		return nil, f.listErr
	}
	return append([]Candidate(nil), f.candidates...), nil
}

func (f fakeGraphReader) CountProjectNodes(ctx context.Context, projectID uuid.UUID) (int, error) {
	if f.countErr != nil {
		return 0, f.countErr
	}
	return f.nodeCount, nil
}

type fakeCompletionProvider struct {
	content string
}

func (f fakeCompletionProvider) Name() string    { return "fake-llm" }
func (f fakeCompletionProvider) Available() bool { return true }
func (f fakeCompletionProvider) Complete(ctx context.Context, req generation.CompletionRequest) (*generation.CompletionResult, error) {
	return &generation.CompletionResult{Provider: "fake-llm", Model: req.Model, Content: f.content}, nil
}
