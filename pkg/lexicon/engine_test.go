package lexicon

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"
	"time"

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
			source_kind text NOT NULL DEFAULT 'manual',
			profile_role text,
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
			entry_kind text NOT NULL DEFAULT 'concept',
			scope text NOT NULL,
			scope_ref text NOT NULL,
			term text NOT NULL,
			category text NOT NULL DEFAULT 'concept',
			definition text NOT NULL,
			usage text NOT NULL DEFAULT '',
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
	require.NoError(t, db.Exec(`CREATE UNIQUE INDEX uq_lexicon_terms_stable ON lexicon_terms(project_id, entry_kind, scope, scope_ref, term)`).Error)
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

func TestExtractorIgnoresGeneratedArtifactProfileCandidates(t *testing.T) {
	db := testLexiconDB(t)
	ctx := context.Background()
	projectID := uuid.New()

	insertSourceDoc := func(itemID, revisionID uuid.UUID, filePath, name, sourceKind, content string) {
		t.Helper()
		require.NoError(t, db.Exec(
			`INSERT INTO project_space_revisions(id, item_id, project_id, content_text) VALUES (?, ?, ?, ?)`,
			revisionID, itemID, projectID, content,
		).Error)
		require.NoError(t, db.Exec(
			`INSERT INTO project_space_items(id, project_id, path, name, source_kind, current_revision_id) VALUES (?, ?, ?, ?, ?, ?)`,
			itemID, projectID, filePath, name, sourceKind, revisionID,
		).Error)
	}

	insertSourceDoc(uuid.New(), uuid.New(), "README.md", "README.md", models.SpaceSourceManual, "CodeScalpel GraphRAG")
	insertSourceDoc(uuid.New(), uuid.New(), "artifacts/analysis-7/profile/project-profile.md", "project-profile.md", models.SpaceSourceGenerated, "PhantomPipeline cmd/scalpel pkg/pipeline scalpel.yaml")

	graph := fakeGraphReader{nodeCount: 1, candidates: []Candidate{{
		Term:      "ArtifactRun",
		Scope:     models.LexiconScopeModule,
		ScopeRef:  "pkg/artifact",
		Kind:      "struct",
		Frequency: 1,
		Evidence:  []Evidence{{Source: "graph", NodeID: "n1", File: "pkg/artifact/handlers.go", Anchor: "ArtifactRun"}},
	}}}
	candidates, err := NewExtractor(db, graph).Extract(ctx, projectID)
	require.NoError(t, err)

	for _, candidate := range candidates {
		if candidate.Term == "PhantomPipeline" || candidate.Term == "cmd/scalpel" || candidate.Term == "pkg/pipeline" || candidate.Term == "scalpel.yaml" {
			t.Fatalf("generated artifact profile leaked into lexicon candidates: %#v", candidates)
		}
		for _, ev := range candidate.Evidence {
			if strings.HasPrefix(ev.File, "artifacts/") {
				t.Fatalf("generated artifact profile leaked into candidate evidence: %#v", candidates)
			}
		}
	}
}

func TestExtractorUsesSourceReadmeCandidates(t *testing.T) {
	db := testLexiconDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	source := &fakeSourceFileProvider{
		files: []SourceFileEntry{{Path: "README.md", Name: "README.md", Size: 128}},
		content: map[string]string{
			"README.md": "CodeScalpel GraphRAG ArtifactPipeline",
		},
	}

	candidates, err := NewExtractor(db, fakeGraphReader{nodeCount: 1}).WithSourceFileProvider(source).Extract(ctx, projectID)
	require.NoError(t, err)

	found := false
	for _, candidate := range candidates {
		if candidate.Term != "ArtifactPipeline" {
			continue
		}
		found = true
		require.Equal(t, models.LexiconScopeProject, candidate.Scope)
		require.Equal(t, "project", candidate.ScopeRef)
		require.Len(t, candidate.Evidence, 1)
		require.Equal(t, "source_readme", candidate.Evidence[0].Source)
		require.Equal(t, "README.md", candidate.Evidence[0].File)
	}
	if !found {
		t.Fatalf("source README term was not extracted: %#v", candidates)
	}
}

func TestExtractorCollectsTopLevelDocsWithLimits(t *testing.T) {
	db := testLexiconDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	files := []SourceFileEntry{
		{Path: "README.md", Name: "README.md", Size: 128},
		{Path: "docs/nested/deep.md", Name: "deep.md", Size: 128},
	}
	content := map[string]string{
		"README.md":           "BeforeLimitConcept " + strings.Repeat("x", sourceReadmeMaxBytes) + " AfterLimitConcept",
		"docs/nested/deep.md": "NestedDocConcept",
	}
	for i := 0; i < sourceDocsMaxFiles+2; i++ {
		p := "docs/doc" + string(rune('a'+i)) + ".md"
		files = append(files, SourceFileEntry{Path: p, Name: "doc.md", Size: 128})
		content[p] = "DocConcept" + string(rune('A'+i))
	}
	source := &fakeSourceFileProvider{files: files, content: content}

	candidates, err := NewExtractor(db, fakeGraphReader{nodeCount: 1}).WithSourceFileProvider(source).Extract(ctx, projectID)
	require.NoError(t, err)

	terms := map[string]Candidate{}
	docEvidenceFiles := map[string]bool{}
	for _, candidate := range candidates {
		terms[candidate.Term] = candidate
		for _, ev := range candidate.Evidence {
			if ev.Source == "source_readme" && strings.HasPrefix(ev.File, "docs/") {
				docEvidenceFiles[ev.File] = true
			}
		}
	}
	if _, ok := terms["BeforeLimitConcept"]; !ok {
		t.Fatalf("README content before byte limit was not extracted: %#v", candidates)
	}
	if _, ok := terms["AfterLimitConcept"]; ok {
		t.Fatalf("README content after byte limit was extracted: %#v", candidates)
	}
	if _, ok := terms["NestedDocConcept"]; ok {
		t.Fatalf("nested docs file should not be extracted: %#v", candidates)
	}
	require.Equal(t, sourceDocsMaxFiles, len(docEvidenceFiles))
}

func TestEngineBuildFailsWhenGraphIsNotConfigured(t *testing.T) {
	db := testLexiconDB(t)
	_, err := NewEngine(db, nil, &fakeCompletionProvider{}, "fake-model").Build(context.Background(), uuid.New(), "v1")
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
	_, err := NewEngine(db, fakeGraphReader{countErr: graphErr}, &fakeCompletionProvider{}, "fake-model").Build(context.Background(), uuid.New(), "v1")
	if !errors.Is(err, graphErr) {
		t.Fatalf("expected graph availability error, got %v", err)
	}
}

func TestEngineBuildFailsWhenNonEmptyGraphYieldsZeroCandidates(t *testing.T) {
	db := testLexiconDB(t)
	_, err := NewEngine(db, fakeGraphReader{nodeCount: 79441}, &fakeCompletionProvider{}, "fake-model").Build(context.Background(), uuid.New(), "v1")
	if err == nil {
		t.Fatal("expected non-empty graph with zero candidates to fail, got nil")
	}
	if !strings.Contains(err.Error(), "graph_nodes=79441") || !strings.Contains(err.Error(), "candidates=0") {
		t.Fatalf("expected diagnostic counts in error, got %v", err)
	}
}

func TestEngineBuildAllowsEmptyGraphEmptyLexicon(t *testing.T) {
	db := testLexiconDB(t)
	result, err := NewEngine(db, fakeGraphReader{nodeCount: 0}, &fakeCompletionProvider{}, "fake-model").Build(context.Background(), uuid.New(), "v1")
	require.NoError(t, err)
	require.Equal(t, 0, result.CandidateCount)
	require.Equal(t, 0, result.TermCount)
}

func TestEngineBuildFailsWhenSymbolStageFailsAfterConceptStage(t *testing.T) {
	db := testLexiconDB(t)
	projectID := uuid.New()
	graphErr := errors.New("symbol graph unavailable")
	graph := &flakySymbolGraphReader{
		candidates: []Candidate{{
			Term:      "ArtifactRun",
			Scope:     models.LexiconScopeModule,
			ScopeRef:  "pkg/artifact",
			Kind:      "struct",
			Frequency: 1,
			Evidence:  []Evidence{{Source: "graph", NodeID: "n1", File: "pkg/artifact/handlers.go", Anchor: "ArtifactRun"}},
		}},
		secondErr: graphErr,
	}
	provider := &fakeCompletionProvider{content: `{"terms":[{"term":"ArtifactRun","scope":"module","scope_ref":"pkg/artifact","category":"pattern","definition":"产物轨运行登记","usage":"artifact_runs 记录产物轨状态","domain":"artifact","candidate_count":1,"evidence":[{"source":"graph","node_id":"n1"}]}]}`}

	_, err := NewEngine(db, graph, provider, "fake-model").Build(context.Background(), projectID, "analysis-1")
	if !errors.Is(err, graphErr) {
		t.Fatalf("expected symbol stage error, got %v", err)
	}
}

func TestEngineBuildDistillsModulesBeforeProjectWithTopologyInput(t *testing.T) {
	db := testLexiconDB(t)
	projectID := uuid.New()
	graph := fakeGraphReader{
		nodeCount: 1,
		candidates: []Candidate{{
			Term:      "ArtifactRun",
			Scope:     models.LexiconScopeModule,
			ScopeRef:  "pkg/artifact",
			Kind:      "struct",
			Frequency: 1,
			Evidence:  []Evidence{{Source: "graph", NodeID: "n1", File: "pkg/artifact/handlers.go", Anchor: "ArtifactRun"}},
		}},
		topology: ProjectTopology{
			Packages: []PackageTopology{{ScopeRef: "pkg/artifact", NodeID: "package:pkg/artifact", NodeCount: 8, FileCount: 2, SymbolCount: 6}},
			Edges:    []PackageDependency{{From: "pkg/artifact", To: "pkg/lexicon", Kind: "dependency", Count: 3}},
		},
	}
	source := &fakeSourceFileProvider{
		files: []SourceFileEntry{{Path: "README.md", Name: "README.md", Size: 128}},
		content: map[string]string{
			"README.md": "ArtifactPipeline SourceReadmeOnly",
		},
	}
	provider := &fakeCompletionProvider{contents: []string{
		`{"terms":[{"term":"产物轨生命周期","scope":"module","scope_ref":"pkg/artifact","category":"pattern","definition":"围绕产物轨状态推进的生命周期模式","usage":"ArtifactRun 作为 artifact 模块的状态承载符号","domain":"artifact","candidate_count":1,"evidence":[{"source":"graph","node_id":"n1"}]}]}`,
		`{"terms":[{"term":"自底向上架构蒸馏","scope":"project","scope_ref":"project","category":"methodology","definition":"由局部结构事实逐层聚合出系统级概念的方法","usage":"项目级术语由 pkg/artifact 拓扑和产物轨生命周期模块概念共同支撑，README 只补充背景","domain":"architecture","candidate_count":2,"evidence":[{"source":"graph_topology","node_id":"package:pkg/artifact","file":"pkg/artifact","anchor":"pkg/artifact"},{"source":"module_concept","file":"pkg/artifact","anchor":"产物轨生命周期"},{"source":"source_readme","file":"README.md","anchor":"ArtifactPipeline"}]}]}`,
	}}

	result, err := NewEngine(db, graph, provider, "fake-model").WithSourceFileProvider(source).Build(context.Background(), projectID, "analysis-1")
	require.NoError(t, err)
	require.Equal(t, 2, result.ConceptTermCount)
	require.Equal(t, 2, result.BucketCount)
	require.Len(t, provider.requests, 2)
	if !strings.Contains(provider.requests[0].UserPrompt, `"source": "graph"`) || strings.Contains(provider.requests[0].UserPrompt, "graph_topology") {
		t.Fatalf("first request should be module graph facts only:\n%s", provider.requests[0].UserPrompt)
	}
	projectPrompt := provider.requests[1].UserPrompt
	for _, want := range []string{"graph_topology", "module_concept", "source_readme", "包级拓扑事实", "产物轨生命周期", "ArtifactRun 作为 artifact 模块"} {
		if !strings.Contains(projectPrompt, want) {
			t.Fatalf("project request missing %q:\n%s", want, projectPrompt)
		}
	}

	var projectTerm models.LexiconTerm
	require.NoError(t, db.Where("project_id = ? AND scope = ? AND term = ?", projectID, models.LexiconScopeProject, "自底向上架构蒸馏").First(&projectTerm).Error)
	if !strings.Contains(projectTerm.Evidence, `"source":"graph_topology"`) || !strings.Contains(projectTerm.Evidence, `"source":"module_concept"`) {
		t.Fatalf("project evidence was not anchored to topology/module concepts: %s", projectTerm.Evidence)
	}
}

func TestExtractorFiltersStdlibAndNormalizesSandboxPaths(t *testing.T) {
	db := testLexiconDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	itemID := uuid.New()
	revisionID := uuid.New()
	require.NoError(t, db.Exec(
		`INSERT INTO project_space_revisions(id, item_id, project_id, content_text) VALUES (?, ?, ?, ?)`,
		revisionID, itemID, projectID, "module github.com/quboliu/code-scalpel/backend\n\ngo 1.25\n",
	).Error)
	require.NoError(t, db.Exec(
		`INSERT INTO project_space_items(id, project_id, path, name, current_revision_id) VALUES (?, ?, ?, ?, ?)`,
		itemID, projectID, "go.mod", "go.mod", revisionID,
	).Error)

	graph := fakeGraphReader{nodeCount: 3, candidates: []Candidate{
		{
			Term:     "md5",
			Scope:    models.LexiconScopeModule,
			ScopeRef: "crypto/md5",
			Kind:     "package",
			Evidence: []Evidence{{Source: "graph", NodeID: "pkg:crypto/md5", Anchor: "crypto/md5"}},
		},
		{
			Term:     "agent",
			Scope:    models.LexiconScopeModule,
			ScopeRef: "github.com/quboliu/code-scalpel/backend/pkg/agent",
			Kind:     "package",
			Evidence: []Evidence{{Source: "graph", NodeID: "pkg:github.com/quboliu/code-scalpel/backend/pkg/agent", Anchor: "github.com/quboliu/code-scalpel/backend/pkg/agent"}},
		},
		{
			Term:     "Engine",
			Scope:    models.LexiconScopeModule,
			ScopeRef: "/tmp/job-123/source/pkg/agent",
			Kind:     "struct",
			Evidence: []Evidence{{
				Source: "graph",
				NodeID: "struct:github.com/quboliu/code-scalpel/backend/pkg/agent.Engine",
				File:   "/tmp/job-123/source/pkg/agent/engine.go:12:3",
				Anchor: "github.com/quboliu/code-scalpel/backend/pkg/agent.Engine",
			}},
		},
	}}

	candidates, err := NewExtractor(db, graph).Extract(ctx, projectID)
	require.NoError(t, err)
	require.Len(t, candidates, 2)
	for _, candidate := range candidates {
		if candidate.ScopeRef == "crypto/md5" || candidate.Term == "md5" {
			t.Fatalf("stdlib candidate leaked into lexicon candidates: %#v", candidates)
		}
		if candidate.Term == "Engine" {
			require.Equal(t, "pkg/agent", candidate.ScopeRef)
			require.Equal(t, "pkg/agent/engine.go", candidate.Evidence[0].File)
		}
	}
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
			Category:       models.LexiconCategoryPattern,
			Definition:     "旧定义",
			Usage:          "旧体现",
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
			Category:       models.LexiconCategoryPattern,
			Definition:     "更新后的定义",
			Usage:          "通过 artifact_runs 记录四轨产物状态",
			Aliases:        []string{"run"},
			Domain:         "pipeline",
			Evidence:       []Evidence{{Source: "graph", NodeID: "n2"}},
			CandidateCount: 2,
		},
		{
			Term:           "LexiconTerm",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Category:       models.LexiconCategoryConcept,
			Definition:     "术语册结构化行",
			Usage:          "承载 term/category/usage/evidence 的机器查询行",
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
	require.Equal(t, models.LexiconCategoryPattern, term.Category)
	require.Equal(t, "通过 artifact_runs 记录四轨产物状态", term.Usage)
	require.Equal(t, "v1", term.FirstSeenVersion)
	require.Equal(t, "v2", term.LastSeenVersion)
}

func TestStoreUpsertTermsReplacesProjectAnalysisVersion(t *testing.T) {
	db := testLexiconDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	store := NewStore(db)

	_, err := store.UpsertTerms(ctx, projectID, "old-analysis", []NormalizedTerm{
		{
			Term:           "旧口径词条",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Category:       models.LexiconCategoryConcept,
			Definition:     "旧定义",
			Usage:          "旧体现",
			Domain:         "project",
			Evidence:       []Evidence{{Source: "graph", NodeID: "old"}},
			CandidateCount: 1,
		},
	})
	require.NoError(t, err)

	written, err := store.UpsertTerms(ctx, projectID, "new-analysis", []NormalizedTerm{
		{
			Term:           "新口径词条",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Category:       models.LexiconCategoryMethodology,
			Definition:     "新定义",
			Usage:          "新体现",
			Domain:         "project",
			Evidence:       []Evidence{{Source: "graph", NodeID: "new"}},
			CandidateCount: 1,
		},
	})
	require.NoError(t, err)
	require.Equal(t, 1, written)

	var count int64
	require.NoError(t, db.Model(&models.LexiconTerm{}).Where("project_id = ?", projectID).Count(&count).Error)
	require.Equal(t, int64(1), count)

	var term models.LexiconTerm
	require.NoError(t, db.Where("project_id = ?", projectID).First(&term).Error)
	require.Equal(t, "new-analysis", term.AnalysisVersion)
	require.Equal(t, "新口径词条", term.Term)
}

func TestStoreUpsertTermsReplacesByEntryKind(t *testing.T) {
	db := testLexiconDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	store := NewStore(db)

	_, err := store.UpsertConceptTerms(ctx, projectID, "analysis-1", []NormalizedTerm{
		{
			Term:           "ArtifactRun",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Category:       models.LexiconCategoryPattern,
			Definition:     "概念定义",
			Usage:          "概念体现",
			Domain:         "artifact",
			Evidence:       []Evidence{{Source: "graph", NodeID: "concept"}},
			CandidateCount: 1,
		},
	})
	require.NoError(t, err)
	_, err = store.UpsertSymbolTerms(ctx, projectID, "analysis-1", []NormalizedTerm{
		{
			Term:           "ArtifactRun",
			Scope:          models.LexiconScopeFile,
			ScopeRef:       "pkg/artifact/handlers.go",
			Definition:     "符号定义",
			Domain:         "symbol",
			Evidence:       []Evidence{{Source: "graph", NodeID: "symbol", File: "pkg/artifact/handlers.go"}},
			CandidateCount: 1,
		},
	})
	require.NoError(t, err)

	written, err := store.UpsertConceptTerms(ctx, projectID, "analysis-2", []NormalizedTerm{
		{
			Term:           "LexiconTerm",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Category:       models.LexiconCategoryConcept,
			Definition:     "新概念",
			Usage:          "新体现",
			Domain:         "lexicon",
			Evidence:       []Evidence{{Source: "graph", NodeID: "concept-2"}},
			CandidateCount: 1,
		},
	})
	require.NoError(t, err)
	require.Equal(t, 1, written)

	var conceptCount int64
	require.NoError(t, db.Model(&models.LexiconTerm{}).Where("project_id = ? AND entry_kind = ?", projectID, models.LexiconEntryKindConcept).Count(&conceptCount).Error)
	require.Equal(t, int64(1), conceptCount)
	var symbolCount int64
	require.NoError(t, db.Model(&models.LexiconTerm{}).Where("project_id = ? AND entry_kind = ?", projectID, models.LexiconEntryKindSymbol).Count(&symbolCount).Error)
	require.Equal(t, int64(1), symbolCount)

	var symbol models.LexiconTerm
	require.NoError(t, db.Where("project_id = ? AND entry_kind = ?", projectID, models.LexiconEntryKindSymbol).First(&symbol).Error)
	require.Equal(t, "ArtifactRun", symbol.Term)
	require.Equal(t, "analysis-1", symbol.AnalysisVersion)
}

func TestStoreUpsertTermsDeduplicatesBatchConflictKeys(t *testing.T) {
	db := testLexiconDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	store := NewStore(db)

	written, err := store.UpsertConceptTerms(ctx, projectID, "analysis-1", []NormalizedTerm{
		{
			Term:           "Redis event loop",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Category:       models.LexiconCategoryPattern,
			Definition:     "first definition",
			Usage:          "first usage",
			Domain:         "redis",
			Evidence:       []Evidence{{Source: "graph", NodeID: "first", File: "src/server.c"}},
			CandidateCount: 1,
		},
		{
			Term:           "Redis event loop",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Category:       models.LexiconCategoryPattern,
			Definition:     "second definition",
			Usage:          "second usage",
			Domain:         "redis",
			Evidence:       []Evidence{{Source: "graph", NodeID: "second", File: "src/networking.c"}},
			CandidateCount: 2,
		},
	})
	require.NoError(t, err)
	require.Equal(t, 1, written)

	var rows []models.LexiconTerm
	require.NoError(t, db.Where("project_id = ?", projectID).Find(&rows).Error)
	require.Len(t, rows, 1)
	require.Equal(t, 3, rows[0].CandidateCount)
	if !strings.Contains(rows[0].Evidence, "first") || !strings.Contains(rows[0].Evidence, "second") {
		t.Fatalf("merged evidence = %s, want both evidence anchors", rows[0].Evidence)
	}
}

func TestStoreUpsertTermsRejectsEmptyEvidence(t *testing.T) {
	db := testLexiconDB(t)
	ctx := context.Background()
	projectID := uuid.New()
	store := NewStore(db)

	written, err := store.UpsertTerms(ctx, projectID, "v1", []NormalizedTerm{
		{
			Term:           "Phantom",
			Scope:          models.LexiconScopeProject,
			ScopeRef:       "project",
			Category:       models.LexiconCategoryConcept,
			Definition:     "无证据词条",
			Usage:          "缺少 evidence 时拒收",
			Domain:         "project",
			CandidateCount: 1,
		},
	})
	require.NoError(t, err)
	require.Equal(t, 0, written)

	var count int64
	require.NoError(t, db.Model(&models.LexiconTerm{}).Count(&count).Error)
	require.Equal(t, int64(0), count)
}

func TestSymbolAnnotatorTruncatesFilesAndSymbolsWithExportPriority(t *testing.T) {
	annotator := NewSymbolAnnotator(SymbolGlossaryOptions{FileLimit: 1, TermLimit: 2})
	terms, stats := annotator.Annotate([]Candidate{
		{
			Term:      "internalHelper",
			Kind:      "function",
			Scope:     models.LexiconScopeModule,
			ScopeRef:  "pkg/internal",
			Frequency: 10,
			Evidence:  []Evidence{{Source: "graph", NodeID: "n1", File: "pkg/internal/helper.go", Anchor: "internalHelper"}},
		},
		{
			Term:      "ExportedService",
			Kind:      "function",
			Scope:     models.LexiconScopeModule,
			ScopeRef:  "pkg/api",
			Frequency: 1,
			Evidence:  []Evidence{{Source: "graph", NodeID: "n2", File: "pkg/api/service.go", Anchor: "ExportedService"}},
		},
		{
			Term:      "AnotherExport",
			Kind:      "struct",
			Scope:     models.LexiconScopeModule,
			ScopeRef:  "pkg/api",
			Frequency: 1,
			Evidence:  []Evidence{{Source: "graph", NodeID: "n3", File: "pkg/api/model.go", Anchor: "AnotherExport"}},
		},
	})
	require.Equal(t, 3, stats.CandidateCount)
	require.Equal(t, 2, stats.ModuleCount)
	require.Equal(t, 1, stats.FileCount)
	require.Equal(t, 2, stats.TermCount)
	require.Equal(t, 3, stats.TruncatedCount)

	symbolNames := map[string]bool{}
	fileScopes := map[string]bool{}
	for _, term := range terms {
		if term.Scope == models.LexiconScopeFile && term.Term == "internalHelper" || term.Term == "ExportedService" || term.Term == "AnotherExport" {
			symbolNames[term.Term] = true
		}
		if term.Scope == models.LexiconScopeFile && strings.HasSuffix(term.Term, ".go") {
			fileScopes[term.ScopeRef] = true
		}
	}
	if symbolNames["internalHelper"] {
		t.Fatalf("non-exported high-frequency symbol should be truncated after exported symbols: %#v", terms)
	}
	if !symbolNames["ExportedService"] || !symbolNames["AnotherExport"] {
		t.Fatalf("exported symbols were not retained: %#v", terms)
	}
	if !fileScopes["pkg/api/model.go"] && !fileScopes["pkg/api/service.go"] {
		t.Fatalf("exported file was not retained: %#v", terms)
	}
}

func TestNormalizerUsesProviderBucketResponse(t *testing.T) {
	provider := &fakeCompletionProvider{content: `{"terms":[{"term":"fail-closed 双形态登记","scope":"project","scope_ref":"project","category":"pattern","definition":"登记完成前同时满足结构化记录与可读产物的保护模式","usage":"artifact lexicon 轨必须写入 lexicon_terms 并发布 lexicon.md/csv 后才置为 succeeded","aliases":["ArtifactRun"],"domain":"pipeline","candidate_count":1,"evidence":[{"source":"graph","node_id":"n1"}]}]}`}
	terms, buckets, quality, err := NewNormalizer(provider, "fake-model").Normalize(context.Background(), []Candidate{
		{Term: "ArtifactRun", Scope: models.LexiconScopeProject, ScopeRef: "project", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n1", Anchor: "ArtifactRun"}}},
	})
	require.NoError(t, err)
	require.Equal(t, 1, buckets)
	require.Equal(t, 0, quality.DroppedTermCount)
	require.Len(t, terms, 1)
	require.Equal(t, "fail-closed 双形态登记", terms[0].Term)
	require.Equal(t, models.LexiconCategoryPattern, terms[0].Category)
	require.Equal(t, "artifact lexicon 轨必须写入 lexicon_terms 并发布 lexicon.md/csv 后才置为 succeeded", terms[0].Usage)
	require.Equal(t, "pipeline", terms[0].Domain)
	if len(provider.requests) != 1 || !strings.Contains(provider.requests[0].SystemPrompt, "复现级概念词汇") || !strings.Contains(provider.requests[0].SystemPrompt, "禁止输出逐文件/逐函数职责说明") {
		t.Fatalf("normalization prompt was not redefined for reconstruction lexicon: %#v", provider.requests)
	}
}

func TestNormalizerRejectsTermsWithoutCandidateEvidence(t *testing.T) {
	provider := &fakeCompletionProvider{content: `{"terms":[
		{"term":"ArtifactRun","scope":"project","scope_ref":"project","category":"concept","definition":"产物轨运行登记","usage":"通过 artifact_runs 表表达产物轨状态","domain":"readme","candidate_count":1,"evidence":[{"source":"graph","node_id":"n1"}]},
		{"term":"PhantomPipeline","scope":"project","scope_ref":"project","category":"concept","definition":"候选外实体","usage":"无证据体现","domain":"analysis","candidate_count":1,"evidence":[]},
		{"term":"cmd/scalpel","scope":"project","scope_ref":"project","category":"concept","definition":"不存在目录","usage":"无锚定目录","domain":"readme","candidate_count":1,"evidence":[{"source":"readme","file":"cmd/scalpel","anchor":"cmd/scalpel"}]}
	]}`}
	terms, _, quality, err := NewNormalizer(provider, "fake-model").Normalize(context.Background(), []Candidate{
		{
			Term:       "ArtifactRun",
			Scope:      models.LexiconScopeProject,
			ScopeRef:   "project",
			DomainHint: "artifact",
			Frequency:  1,
			Evidence:   []Evidence{{Source: "graph", NodeID: "n1", File: "pkg/artifact/processor.go", Anchor: "ArtifactRun"}},
		},
	})
	require.NoError(t, err)
	require.Len(t, terms, 1)
	require.Equal(t, "ArtifactRun", terms[0].Term)
	require.Equal(t, "artifact", terms[0].Domain)
	require.Equal(t, 2, quality.DroppedTermCount)
	require.Equal(t, 1, quality.DroppedTermReasons["empty_evidence"])
	require.Equal(t, 1, quality.DroppedTermReasons["unanchored_evidence"])
}

func TestProjectNormalizerRejectsReadmeOnlyAndInputExternalEvidence(t *testing.T) {
	provider := &fakeCompletionProvider{content: `{"terms":[
		{"term":"结构事实聚合","scope":"project","scope_ref":"project","category":"methodology","definition":"以结构事实归纳系统级模式的方法","usage":"由 pkg/artifact 拓扑和 README 背景共同支撑","domain":"architecture","candidate_count":2,"evidence":[{"source":"graph_topology","node_id":"package:pkg/artifact","file":"pkg/artifact","anchor":"pkg/artifact"},{"source":"readme","file":"README.md","anchor":"ArtifactPipeline"}]},
		{"term":"README 单锚概念","scope":"project","scope_ref":"project","category":"concept","definition":"只由 README 支撑的概念","usage":"只引用 README 背景","domain":"project","candidate_count":1,"evidence":[{"source":"source_readme","file":"README.md","anchor":"ArtifactPipeline"}]},
		{"term":"cmd/scalpel 幻觉入口","scope":"project","scope_ref":"project","category":"concept","definition":"输入外路径","usage":"引用不存在的命令入口","domain":"project","candidate_count":1,"evidence":[{"source":"graph_topology","file":"cmd/scalpel","anchor":"cmd/scalpel"}]}
	]}`}
	candidates := append(
		topologyCandidates(ProjectTopology{Packages: []PackageTopology{{ScopeRef: "pkg/artifact", NodeID: "package:pkg/artifact", NodeCount: 5, FileCount: 2, SymbolCount: 3}}}),
		Candidate{
			Term:       "ArtifactPipeline",
			Scope:      models.LexiconScopeProject,
			ScopeRef:   "project",
			Kind:       "source_readme_background",
			DomainHint: "project",
			Frequency:  1,
			Evidence:   []Evidence{{Source: "source_readme", File: "README.md", Anchor: "ArtifactPipeline"}},
		},
	)

	terms, _, quality, err := NewNormalizer(provider, "fake-model").NormalizeProject(context.Background(), candidates)
	require.NoError(t, err)
	require.Len(t, terms, 1)
	require.Equal(t, "结构事实聚合", terms[0].Term)
	require.Equal(t, models.LexiconScopeProject, terms[0].Scope)
	require.Equal(t, "project", terms[0].ScopeRef)
	require.Len(t, terms[0].Evidence, 2)
	require.Equal(t, "source_readme", terms[0].Evidence[1].Source)
	require.Equal(t, 2, quality.DroppedTermCount)
	require.Equal(t, 1, quality.DroppedTermReasons["missing_project_structural_evidence"])
	require.Equal(t, 1, quality.DroppedTermReasons["unanchored_evidence"])
}

func TestNormalizerRejectsTermsWithoutCategoryOrUsage(t *testing.T) {
	provider := &fakeCompletionProvider{content: `{"terms":[
		{"term":"ArtifactRun","scope":"project","scope_ref":"project","definition":"产物轨运行登记","usage":"通过 artifact_runs 表表达产物轨状态","domain":"artifact","candidate_count":1,"evidence":[{"source":"graph","node_id":"n1"}]},
		{"term":"证据锚定拒收","scope":"project","scope_ref":"project","category":"method","definition":"只接收可回溯证据支撑输出的方法","usage":"","domain":"lexicon","candidate_count":1,"evidence":[{"source":"graph","node_id":"n1"}]},
		{"term":"确定性拆桶","scope":"project","scope_ref":"project","category":"methodology","definition":"按稳定顺序分组处理输入的方法","usage":"normalizer 按 scope/scope_ref 分桶并按频次排序","domain":"lexicon","candidate_count":1,"evidence":[{"source":"graph","node_id":"n1"}]}
	]}`}
	terms, _, quality, err := NewNormalizer(provider, "fake-model").Normalize(context.Background(), []Candidate{
		{Term: "ArtifactRun", Scope: models.LexiconScopeProject, ScopeRef: "project", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n1", Anchor: "ArtifactRun"}}},
	})
	require.NoError(t, err)
	require.Len(t, terms, 1)
	require.Equal(t, "确定性拆桶", terms[0].Term)
	require.Equal(t, 2, quality.DroppedTermCount)
	require.Equal(t, 1, quality.DroppedTermReasons["invalid_category"])
	require.Equal(t, 1, quality.DroppedTermReasons["missing_usage"])
}

func TestNormalizerFallsBackToDeterministicTermsWhenProviderTimesOut(t *testing.T) {
	provider := &fakeCompletionProvider{waitForContext: true}
	normalizer := NewNormalizer(provider, "fake-model")
	normalizer.bucketTimeout = time.Millisecond

	terms, buckets, quality, err := normalizer.Normalize(context.Background(), []Candidate{
		{
			Term:      "BuildProfile",
			Scope:     models.LexiconScopeModule,
			ScopeRef:  "pkg/artifact",
			Kind:      "function",
			Frequency: 2,
			Evidence:  []Evidence{{Source: "graph", NodeID: "n1", File: "pkg/artifact/profile.go", Anchor: "BuildProfile"}},
		},
	})

	require.NoError(t, err)
	require.Equal(t, 1, buckets)
	require.Len(t, terms, 1)
	require.Equal(t, "BuildProfile", terms[0].Term)
	require.Equal(t, models.LexiconCategoryMethod, terms[0].Category)
	require.Equal(t, models.LexiconScopeModule, terms[0].Scope)
	require.Equal(t, "pkg/artifact", terms[0].ScopeRef)
	require.Equal(t, 1, quality.FallbackBucketCount)
	require.Equal(t, 1, quality.FallbackTermCount)
	require.Equal(t, 1, quality.FallbackReasons["llm_timeout"])
	require.Len(t, provider.requests, 1)
}

func TestProjectNormalizerFallbackKeepsStructuralEvidenceBoundary(t *testing.T) {
	provider := &fakeCompletionProvider{content: "not json"}
	candidates := append(
		topologyCandidates(ProjectTopology{Packages: []PackageTopology{{ScopeRef: "pkg/artifact", NodeID: "package:pkg/artifact", NodeCount: 5, FileCount: 2, SymbolCount: 3}}}),
		Candidate{
			Term:       "ReadmeOnly",
			Scope:      models.LexiconScopeProject,
			ScopeRef:   "project",
			Kind:       "source_readme_background",
			DomainHint: "project",
			Frequency:  1,
			Evidence:   []Evidence{{Source: "source_readme", File: "README.md", Anchor: "ReadmeOnly"}},
		},
		Candidate{
			Term:       "SourceOnlyTopology",
			Scope:      models.LexiconScopeProject,
			ScopeRef:   "project",
			Kind:       "project_topology_package",
			DomainHint: "architecture",
			Frequency:  1,
			Evidence:   []Evidence{{Source: "graph_topology"}},
		},
	)

	terms, buckets, quality, err := NewNormalizer(provider, "fake-model").NormalizeProject(context.Background(), candidates)

	require.NoError(t, err)
	require.Equal(t, 1, buckets)
	require.Len(t, terms, 1)
	require.Equal(t, models.LexiconScopeProject, terms[0].Scope)
	require.Equal(t, "project", terms[0].ScopeRef)
	require.Equal(t, models.LexiconCategoryPattern, terms[0].Category)
	require.Equal(t, 1, quality.FallbackBucketCount)
	require.Equal(t, 1, quality.FallbackReasons["llm_parse_non_json"])
	require.Equal(t, 2, quality.DroppedTermReasons["missing_project_structural_evidence"])
}

func TestNormalizerDoesNotFallbackOnProviderFailure(t *testing.T) {
	_, buckets, quality, err := NewNormalizer(&fakeCompletionProvider{err: errors.New("401 unauthorized")}, "fake-model").Normalize(context.Background(), []Candidate{
		{Term: "ArtifactRun", Scope: models.LexiconScopeProject, ScopeRef: "project", Kind: "class", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n1", Anchor: "ArtifactRun"}}},
	})

	if err == nil {
		t.Fatal("expected provider failure to remain an error")
	}
	require.Equal(t, 1, buckets)
	require.Equal(t, 0, quality.FallbackBucketCount)
	if !strings.Contains(err.Error(), "401 unauthorized") {
		t.Fatalf("expected provider error to be preserved, got %v", err)
	}
}

func TestNormalizerFallsBackWhenProviderIsNotConfigured(t *testing.T) {
	terms, buckets, quality, err := NewNormalizer(nil, "fake-model").Normalize(context.Background(), []Candidate{
		{Term: "ArtifactRun", Scope: models.LexiconScopeProject, ScopeRef: "project", Kind: "class", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n1", Anchor: "ArtifactRun"}}},
	})

	require.NoError(t, err)
	require.Equal(t, 1, buckets)
	require.Len(t, terms, 1)
	require.Equal(t, 1, quality.FallbackBucketCount)
	require.Equal(t, 1, quality.FallbackReasons["provider_unavailable"])
}

func TestNormalizerDoesNotFallbackWhenParentContextIsCanceled(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	_, _, _, err := NewNormalizer(nil, "fake-model").Normalize(ctx, []Candidate{
		{Term: "ArtifactRun", Scope: models.LexiconScopeProject, ScopeRef: "project", Kind: "class", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n1", Anchor: "ArtifactRun"}}},
	})

	if !errors.Is(err, context.Canceled) {
		t.Fatalf("expected parent cancellation, got %v", err)
	}
}

func TestNormalizerLimitsDeterministicFallbackTerms(t *testing.T) {
	candidates := make([]Candidate, 0, moduleFallbackTermLimit+5)
	for i := 0; i < moduleFallbackTermLimit+5; i++ {
		term := fmt.Sprintf("Candidate%d", i)
		candidates = append(candidates, Candidate{
			Term:      term,
			Scope:     models.LexiconScopeProject,
			ScopeRef:  "project",
			Kind:      "class",
			Frequency: 1,
			Evidence:  []Evidence{{Source: "graph", NodeID: fmt.Sprintf("n%d", i), Anchor: term}},
		})
	}

	normalizer := NewNormalizer(nil, "fake-model")
	normalizer.bucketLimit = len(candidates)
	terms, _, quality, err := normalizer.Normalize(context.Background(), candidates)

	require.NoError(t, err)
	require.Len(t, terms, moduleFallbackTermLimit)
	require.Equal(t, 5, quality.DroppedTermReasons["deterministic_fallback_term_limit"])
}

func TestNormalizerFallsBackAfterLLMBucketBudgetIsExhausted(t *testing.T) {
	provider := &fakeCompletionProvider{content: `{"terms":[{"term":"CandidateOne","scope":"project","scope_ref":"project","category":"concept","definition":"一号候选","usage":"一号候选由图谱证据支撑","domain":"project","candidate_count":1,"evidence":[{"source":"graph","node_id":"n1"}]}]}`}
	normalizer := NewNormalizer(provider, "fake-model")
	normalizer.bucketLimit = 1
	normalizer.llmBucketLimit = 1

	terms, buckets, quality, err := normalizer.Normalize(context.Background(), []Candidate{
		{Term: "CandidateOne", Scope: models.LexiconScopeProject, ScopeRef: "project", Kind: "class", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n1", Anchor: "CandidateOne"}}},
		{Term: "CandidateThree", Scope: models.LexiconScopeProject, ScopeRef: "project", Kind: "class", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n3", Anchor: "CandidateThree"}}},
		{Term: "CandidateTwo", Scope: models.LexiconScopeProject, ScopeRef: "project", Kind: "class", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n2", Anchor: "CandidateTwo"}}},
	})

	require.NoError(t, err)
	require.Equal(t, 3, buckets)
	require.Len(t, terms, 3)
	require.Len(t, provider.requests, 1)
	require.Equal(t, 2, quality.FallbackBucketCount)
	require.Equal(t, 2, quality.FallbackReasons["llm_bucket_budget_exhausted"])
}

func TestLocalProjectSourceRefRejectsExternalRuntimeAndModuleCache(t *testing.T) {
	tests := []struct {
		name string
		ref  string
		want string
	}{
		{name: "relative project file", ref: "pkg/artifact/handlers.go", want: "pkg/artifact/handlers.go"},
		{name: "absolute extracted source file", ref: "/work/jobs/123/source/cmd/scalpel/main.go", want: "cmd/scalpel/main.go"},
		{name: "goroot file", ref: "/usr/local/go/src/bytes/bytes.go", want: ""},
		{name: "module cache file", ref: "/home/dev/go/pkg/mod/github.com/acme/lib@v1.2.3/lib.go", want: ""},
		{name: "relative tmp file", ref: "tmp/build/generated.go", want: ""},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			require.Equal(t, tt.want, localProjectSourceRef(tt.ref))
		})
	}
}

type fakeGraphReader struct {
	candidates  []Candidate
	nodeCount   int
	countErr    error
	listErr     error
	topology    ProjectTopology
	topologyErr error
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

func (f fakeGraphReader) ProjectTopology(ctx context.Context, projectID uuid.UUID) (ProjectTopology, error) {
	if f.topologyErr != nil {
		return ProjectTopology{}, f.topologyErr
	}
	if len(f.topology.Packages) > 0 || len(f.topology.Edges) > 0 {
		return f.topology, nil
	}
	return fakeTopologyFromCandidates(f.candidates), nil
}

func fakeTopologyFromCandidates(candidates []Candidate) ProjectTopology {
	byScope := map[string]*PackageTopology{}
	for _, candidate := range candidates {
		scopeRef := topPackageScope(candidate.ScopeRef)
		if scopeRef == "" {
			for _, ev := range candidate.Evidence {
				scopeRef = topPackageScope(ev.File)
				if scopeRef != "" {
					break
				}
			}
		}
		if scopeRef == "" || scopeRef == "project" {
			continue
		}
		pkg := byScope[scopeRef]
		if pkg == nil {
			pkg = &PackageTopology{ScopeRef: scopeRef, NodeID: "package:" + scopeRef}
			byScope[scopeRef] = pkg
		}
		pkg.NodeCount += max(1, candidate.Frequency)
		if candidate.Kind == "file" {
			pkg.FileCount++
		} else {
			pkg.SymbolCount++
		}
	}
	packages := make([]PackageTopology, 0, len(byScope))
	for _, pkg := range byScope {
		packages = append(packages, *pkg)
	}
	return ProjectTopology{Packages: packages}
}

type fakeSourceFileProvider struct {
	files   []SourceFileEntry
	content map[string]string
}

func (f *fakeSourceFileProvider) ListProjectFiles(ctx context.Context, projectID string) ([]SourceFileEntry, int, int, error) {
	return append([]SourceFileEntry(nil), f.files...), len(f.files), 0, nil
}

func (f *fakeSourceFileProvider) GetContentByProjectID(ctx context.Context, projectID, filePath string) (string, error) {
	content, ok := f.content[filePath]
	if !ok {
		return "", errors.New("source file not found")
	}
	return content, nil
}

type fakeCompletionProvider struct {
	content        string
	contents       []string
	requests       []generation.CompletionRequest
	err            error
	waitForContext bool
	unavailable    bool
}

func (f *fakeCompletionProvider) Name() string    { return "fake-llm" }
func (f *fakeCompletionProvider) Available() bool { return !f.unavailable }
func (f *fakeCompletionProvider) Complete(ctx context.Context, req generation.CompletionRequest) (*generation.CompletionResult, error) {
	f.requests = append(f.requests, req)
	if f.waitForContext {
		<-ctx.Done()
		return nil, ctx.Err()
	}
	if f.err != nil {
		return nil, f.err
	}
	content := f.content
	if len(f.contents) > 0 {
		content = f.contents[0]
		f.contents = f.contents[1:]
	}
	return &generation.CompletionResult{Provider: "fake-llm", Model: req.Model, Content: content}, nil
}

type flakySymbolGraphReader struct {
	candidates []Candidate
	secondErr  error
	calls      int
}

func (f *flakySymbolGraphReader) CountProjectNodes(ctx context.Context, projectID uuid.UUID) (int, error) {
	return len(f.candidates), nil
}

func (f *flakySymbolGraphReader) ListSymbolCandidates(ctx context.Context, projectID uuid.UUID, limit int) ([]Candidate, error) {
	f.calls++
	if f.calls > 1 && f.secondErr != nil {
		return nil, f.secondErr
	}
	return append([]Candidate(nil), f.candidates...), nil
}

func (f *flakySymbolGraphReader) ProjectTopology(ctx context.Context, projectID uuid.UUID) (ProjectTopology, error) {
	return fakeTopologyFromCandidates(f.candidates), nil
}

func TestParseNormalizedTermsExtractsJSONFromFencedText(t *testing.T) {
	content := "可以，下面是归一结果：\n```json\n{\"terms\":[{\"term\":\"ArtifactRun\",\"scope\":\"project\",\"scope_ref\":\"project\",\"category\":\"concept\",\"definition\":\"产物轨运行登记\",\"usage\":\"通过 artifact_runs 表表达产物轨状态\"}]}\n```\n已完成。"
	terms, err := parseNormalizedTerms(content)
	require.NoError(t, err)
	require.Len(t, terms, 1)
	require.Equal(t, "ArtifactRun", terms[0].Term)
	require.Equal(t, models.LexiconCategoryConcept, terms[0].Category)
	require.Equal(t, "产物轨运行登记", terms[0].Definition)
	require.Equal(t, "通过 artifact_runs 表表达产物轨状态", terms[0].Usage)
}

func TestParseNormalizedTermsClassifiesTruncatedResponse(t *testing.T) {
	_, err := parseNormalizedTerms(`{"terms":[{"term":"ArtifactRun","definition":"产物轨运行登记"}`)
	if err == nil {
		t.Fatal("expected truncated JSON error, got nil")
	}
	msg := err.Error()
	if !strings.Contains(msg, "截断") || !strings.Contains(msg, "response_len=") || !strings.Contains(msg, "response_head=") {
		t.Fatalf("expected truncated diagnostic with length and head, got %v", err)
	}
}

func TestParseNormalizedTermsClassifiesEmptyResponse(t *testing.T) {
	_, err := parseNormalizedTerms(" \n\t ")
	if err == nil {
		t.Fatal("expected empty response error, got nil")
	}
	msg := err.Error()
	if !strings.Contains(msg, "空响应") || !strings.Contains(msg, "response_len=0") {
		t.Fatalf("expected empty response diagnostic, got %v", err)
	}
}

func TestParseNormalizedTermsClassifiesNonJSONResponse(t *testing.T) {
	_, err := parseNormalizedTerms("模型拒绝返回结构化结果，请稍后重试。")
	if err == nil {
		t.Fatal("expected non JSON response error, got nil")
	}
	msg := err.Error()
	if !strings.Contains(msg, "非 JSON") || !strings.Contains(msg, "response_len=") || !strings.Contains(msg, "response_head=") {
		t.Fatalf("expected non JSON diagnostic with length and head, got %v", err)
	}
}

func TestNormalizerSplitsTruncatedBucketDeterministically(t *testing.T) {
	provider := &fakeCompletionProvider{contents: []string{
		`{"terms":[{"term":"CandidateOne","definition":"截断"}`,
		`{"terms":[{"term":"CandidateFour","scope":"project","scope_ref":"project","category":"concept","definition":"四号候选","usage":"四号体现","evidence":[{"source":"graph","node_id":"n4"}]},{"term":"CandidateOne","scope":"project","scope_ref":"project","category":"concept","definition":"一号候选","usage":"一号体现","evidence":[{"source":"graph","node_id":"n1"}]}]}`,
		`{"terms":[{"term":"CandidateThree","scope":"project","scope_ref":"project","category":"concept","definition":"三号候选","usage":"三号体现","evidence":[{"source":"graph","node_id":"n3"}]},{"term":"CandidateTwo","scope":"project","scope_ref":"project","category":"concept","definition":"二号候选","usage":"二号体现","evidence":[{"source":"graph","node_id":"n2"}]}]}`,
	}}
	normalizer := NewNormalizer(provider, "fake-model")
	normalizer.bucketLimit = 4
	terms, buckets, quality, err := normalizer.Normalize(context.Background(), []Candidate{
		{Term: "CandidateOne", Scope: models.LexiconScopeProject, ScopeRef: "project", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n1", Anchor: "CandidateOne"}}},
		{Term: "CandidateTwo", Scope: models.LexiconScopeProject, ScopeRef: "project", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n2", Anchor: "CandidateTwo"}}},
		{Term: "CandidateThree", Scope: models.LexiconScopeProject, ScopeRef: "project", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n3", Anchor: "CandidateThree"}}},
		{Term: "CandidateFour", Scope: models.LexiconScopeProject, ScopeRef: "project", Frequency: 1, Evidence: []Evidence{{Source: "graph", NodeID: "n4", Anchor: "CandidateFour"}}},
	})
	require.NoError(t, err)
	require.Equal(t, 3, buckets)
	require.Equal(t, 0, quality.DroppedTermCount)
	require.Len(t, terms, 4)
	require.Len(t, provider.requests, 3)
	for i, req := range provider.requests {
		if req.MaxTokens <= 0 {
			t.Fatalf("request %d did not set MaxTokens: %#v", i, req)
		}
	}
}
