package artifact

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationapi "github.com/quboliu/code-scalpel/backend/pkg/api/generation"
	graphapi "github.com/quboliu/code-scalpel/backend/pkg/api/graph"
)

func newArtifactAPITestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	mustExecArtifactTest(t, db, `
		CREATE TABLE projects (
			id text PRIMARY KEY,
			owner_id text NOT NULL,
			name text NOT NULL,
			description text,
			visibility text NOT NULL,
			source_type text NOT NULL,
			source_url text,
			language text,
			latest_successful_run_id text,
			latest_successful_completed_at datetime,
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)
	`)
	mustExecArtifactTest(t, db, `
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
			progress integer,
			options text,
			error_message text,
			attempts integer,
			locked_at datetime,
			started_at datetime,
			completed_at datetime,
			created_at datetime,
			updated_at datetime
		)
	`)
	mustExecArtifactTest(t, db, `
		CREATE TABLE generation_runs (
			id text PRIMARY KEY,
			project_id text NOT NULL,
			requested_by text NOT NULL,
			mode text NOT NULL,
			target_kind text NOT NULL,
			status text NOT NULL DEFAULT 'pending',
			diagram_set_id text NOT NULL,
			diagram_set_version_id text NOT NULL,
			reference_document_ids text NOT NULL DEFAULT '[]',
			source_job_id text,
			source_fingerprint text NOT NULL,
			model_provider text,
			model_name text,
			output_language text NOT NULL DEFAULT 'zh',
			request_config text NOT NULL DEFAULT '{}',
			context_plan text NOT NULL DEFAULT '{}',
			error_message text,
			started_at datetime,
			completed_at datetime,
			created_at datetime,
			updated_at datetime
		)
	`)
	mustExecArtifactTest(t, db, `
		CREATE TABLE generation_artifacts (
			id text PRIMARY KEY,
			generation_run_id text NOT NULL,
			session_id text,
			project_id text NOT NULL,
			artifact_type text NOT NULL,
			engine text NOT NULL,
			title text NOT NULL,
			summary text,
			status text NOT NULL DEFAULT 'draft',
			object_key text,
			inline_content text,
			rendered_meta text NOT NULL DEFAULT '{}',
			preview_text text,
			version_no integer NOT NULL DEFAULT 1,
			parent_artifact_id text,
			created_by text NOT NULL,
			created_at datetime,
			updated_at datetime
		)
	`)
	mustExecArtifactTest(t, db, `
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
			aliases text NOT NULL,
			domain text,
			evidence text NOT NULL,
			candidate_count integer NOT NULL DEFAULT 0,
			first_seen_version text NOT NULL,
			last_seen_version text NOT NULL,
			created_at datetime,
			updated_at datetime
		)
	`)
	mustExecArtifactTest(t, db, `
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
	`)
	mustExecArtifactTest(t, db, `
		CREATE TABLE analysis_runs (
			id text PRIMARY KEY,
			project_id text NOT NULL,
			job_id text NOT NULL,
			source_version text NOT NULL,
			update_decision text NOT NULL DEFAULT 'pending',
			graph_write_status text NOT NULL DEFAULT 'pending',
			fidelity_tier text NOT NULL DEFAULT 'unknown',
			analyzer_key text,
			analysis_stage text NOT NULL DEFAULT 'pending',
			failure_class text,
			failure_stage text,
			capability_manifest text NOT NULL DEFAULT '{}',
			diagnostics_json text NOT NULL DEFAULT '[]',
			started_at datetime,
			completed_at datetime,
			fingerprints_saved_at datetime,
			error_message text,
			created_at datetime,
			updated_at datetime
		)
	`)
	return db
}

func mustExecArtifactTest(t *testing.T, db *gorm.DB, sql string) {
	t.Helper()
	if err := db.Exec(sql).Error; err != nil {
		t.Fatalf("exec ddl: %v", err)
	}
}

func TestListLexiconFiltersAndReturnsExports(t *testing.T) {
	db := newArtifactAPITestDB(t)
	userID := uuid.New()
	projectID := uuid.New()
	now := time.Now().UTC()
	if err := db.Create(&models.Project{
		ID:         projectID,
		OwnerID:    userID,
		Name:       "Code Scalpel",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeGitURL,
		CreatedAt:  now,
		UpdatedAt:  now,
	}).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
	if err := db.Create(&[]models.LexiconTerm{
		{
			ID:               uuid.New(),
			ProjectID:        projectID,
			AnalysisVersion:  "analysis-1",
			EntryKind:        models.LexiconEntryKindConcept,
			Scope:            models.LexiconScopeModule,
			ScopeRef:         "pkg/artifact",
			Term:             "ArtifactRun",
			Category:         models.LexiconCategoryPattern,
			Definition:       "四轨产物运行记录",
			Usage:            "artifact_runs 记录四轨状态，lexicon 轨发布结构化词条和 Space 文件",
			Aliases:          `["run"]`,
			Domain:           "artifact",
			Evidence:         `[{"file":"pkg/artifact/processor.go","start_line":12}]`,
			CandidateCount:   2,
			FirstSeenVersion: "analysis-1",
			LastSeenVersion:  "analysis-1",
			CreatedAt:        now,
			UpdatedAt:        now,
		},
		{
			ID:               uuid.New(),
			ProjectID:        projectID,
			AnalysisVersion:  "analysis-1",
			EntryKind:        models.LexiconEntryKindSymbol,
			Scope:            models.LexiconScopeFile,
			ScopeRef:         "pkg/api/router.go",
			Term:             "Router",
			Category:         models.LexiconCategoryConcept,
			Definition:       "HTTP 路由注册",
			Usage:            "router 将项目 API path 绑定到 handler",
			Aliases:          `[]`,
			Domain:           "api",
			Evidence:         `[]`,
			FirstSeenVersion: "analysis-1",
			LastSeenVersion:  "analysis-1",
			CreatedAt:        now,
			UpdatedAt:        now,
		},
	}).Error; err != nil {
		t.Fatalf("insert terms: %v", err)
	}
	if err := db.Create(&models.ArtifactRun{
		ID:              uuid.New(),
		ProjectID:       projectID,
		AnalysisVersion: "analysis-1",
		Track:           models.ArtifactTrackLexicon,
		Status:          models.ArtifactRunStatusSucceeded,
		ArtifactMeta:    `{"files":{"markdown":{"space_item_id":"11111111-1111-1111-1111-111111111111","path":"artifacts/analysis-1/lexicon/lexicon.md","mime_type":"text/markdown","size":123},"csv":{"space_item_id":"22222222-2222-2222-2222-222222222222","path":"artifacts/analysis-1/lexicon/lexicon.csv","mime_type":"text/csv","size":45},"symbols_markdown":{"space_item_id":"33333333-3333-3333-3333-333333333333","path":"artifacts/analysis-1/lexicon/symbols.md","mime_type":"text/markdown","size":67},"symbols_csv":{"space_item_id":"44444444-4444-4444-4444-444444444444","path":"artifacts/analysis-1/lexicon/symbols.csv","mime_type":"text/csv","size":22}}}`,
		CreatedAt:       now,
		UpdatedAt:       now,
		FinishedAt:      &now,
	}).Error; err != nil {
		t.Fatalf("insert run: %v", err)
	}

	got, err := NewService(NewGormRepository(db), nil, nil).ListLexicon(projectID, userID, ListLexiconFilter{
		AnalysisVersion: "analysis-1",
		Domain:          "artifact",
		EntryKind:       models.LexiconEntryKindConcept,
		Query:           "run",
		Page:            1,
		PageSize:        10,
	})
	if err != nil {
		t.Fatalf("ListLexicon: %v", err)
	}
	if got.Total != 1 || len(got.Terms) != 1 {
		t.Fatalf("terms total=%d len=%d, want 1", got.Total, len(got.Terms))
	}
	if got.Terms[0].Term != "ArtifactRun" || len(got.Terms[0].Evidence) != 1 {
		t.Fatalf("unexpected term response: %#v", got.Terms[0])
	}
	if got.Terms[0].Category != models.LexiconCategoryPattern || got.Terms[0].Usage == "" {
		t.Fatalf("term response missing category/usage: %#v", got.Terms[0])
	}
	if got.Exports.Markdown == nil || got.Exports.CSV == nil {
		t.Fatalf("exports missing: %#v", got.Exports)
	}
	if got.Exports.CSV.Path != "artifacts/analysis-1/lexicon/lexicon.csv" {
		t.Fatalf("csv path = %q", got.Exports.CSV.Path)
	}

	symbols, err := NewService(NewGormRepository(db), nil, nil).ListLexicon(projectID, userID, ListLexiconFilter{
		AnalysisVersion: "analysis-1",
		EntryKind:       models.LexiconEntryKindSymbol,
		Page:            1,
		PageSize:        10,
	})
	if err != nil {
		t.Fatalf("ListLexicon symbols: %v", err)
	}
	if symbols.Total != 1 || symbols.Terms[0].EntryKind != models.LexiconEntryKindSymbol {
		t.Fatalf("unexpected symbols response: %#v", symbols)
	}
	if symbols.Exports.SymbolsMarkdown == nil || symbols.Exports.SymbolsCSV == nil {
		t.Fatalf("symbol exports missing: %#v", symbols.Exports)
	}
}

func TestGetArtifactRunsReturnsPartial(t *testing.T) {
	db := newArtifactAPITestDB(t)
	userID := uuid.New()
	projectID := uuid.New()
	now := time.Now().UTC()
	if err := db.Create(&models.Project{
		ID:         projectID,
		OwnerID:    userID,
		Name:       "Code Scalpel",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeGitURL,
		CreatedAt:  now,
		UpdatedAt:  now,
	}).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
	runs := []models.ArtifactRun{
		{ID: uuid.New(), ProjectID: projectID, AnalysisVersion: "analysis-2", Track: models.ArtifactTrackEnrich, Status: models.ArtifactRunStatusSucceeded, ArtifactMeta: `{}`, CreatedAt: now, UpdatedAt: now},
		{ID: uuid.New(), ProjectID: projectID, AnalysisVersion: "analysis-2", Track: models.ArtifactTrackLexicon, Status: models.ArtifactRunStatusFailed, ErrorMessage: "provider down", ArtifactMeta: `{}`, CreatedAt: now, UpdatedAt: now},
	}
	if err := db.Create(&runs).Error; err != nil {
		t.Fatalf("insert runs: %v", err)
	}

	got, err := NewService(NewGormRepository(db), nil, nil).GetArtifactRuns(projectID, userID, "analysis-2")
	if err != nil {
		t.Fatalf("GetArtifactRuns: %v", err)
	}
	if got.OverallStatus != "partial" {
		t.Fatalf("overall = %q, want partial", got.OverallStatus)
	}
	if len(got.Tracks) != 2 {
		t.Fatalf("tracks = %d, want 2", len(got.Tracks))
	}
}

type revisionRunCreatorCall struct {
	artifactID uuid.UUID
	userID     uuid.UUID
	comment    string
}

type fakeRevisionRunCreator struct {
	run   *models.GenerationRun
	calls []revisionRunCreatorCall
	err   error
}

func (f *fakeRevisionRunCreator) CreateRevisionRunFromArtifact(artifactID, userID uuid.UUID, comment string) (*models.GenerationRun, error) {
	f.calls = append(f.calls, revisionRunCreatorCall{artifactID: artifactID, userID: userID, comment: comment})
	if f.err != nil {
		return nil, f.err
	}
	return f.run, nil
}

func TestCreateRevisionRunDelegatesToRevisionCreator(t *testing.T) {
	artifactID := uuid.New()
	userID := uuid.New()
	runID := uuid.New()
	creator := &fakeRevisionRunCreator{
		run: &models.GenerationRun{ID: runID},
	}

	got, err := NewService(nil, creator, nil).CreateRevisionRun(artifactID, userID, "make it clearer")
	if err != nil {
		t.Fatalf("CreateRevisionRun: %v", err)
	}
	if got.ID != runID {
		t.Fatalf("run id = %s, want %s", got.ID, runID)
	}
	if len(creator.calls) != 1 {
		t.Fatalf("calls len = %d, want 1", len(creator.calls))
	}
	call := creator.calls[0]
	if call.artifactID != artifactID || call.userID != userID || call.comment != "make it clearer" {
		t.Fatalf("call = %#v, want artifact/user/comment forwarded", call)
	}
}

func TestCreateRevisionRunRequiresRevisionCreator(t *testing.T) {
	_, err := NewService(nil, nil, nil).CreateRevisionRun(uuid.New(), uuid.New(), "")
	if !errors.Is(err, ErrArtifactRevisionUnavailable) {
		t.Fatalf("err = %v, want ErrArtifactRevisionUnavailable", err)
	}
}

func TestCreateRevisionRunPropagatesRevisionCreatorError(t *testing.T) {
	wantErr := errors.New("revision rejected")
	creator := &fakeRevisionRunCreator{err: wantErr}

	_, err := NewService(nil, creator, nil).CreateRevisionRun(uuid.New(), uuid.New(), "")
	if !errors.Is(err, wantErr) {
		t.Fatalf("err = %v, want %v", err, wantErr)
	}
}

func TestGenerationRevisionRunCreatorTranslatesGenerationErrors(t *testing.T) {
	tests := []struct {
		name string
		in   error
		want error
	}{
		{name: "not authorized", in: generationapi.ErrGenerationNotAuthorized, want: ErrArtifactNotAuthorized},
		{name: "artifact not found", in: generationapi.ErrGenerationArtifactNotFound, want: ErrArtifactNotFound},
		{name: "diagram set not found", in: generationapi.ErrGenerationDiagramSetNotFound, want: ErrArtifactRevisionDiagramSetNotFound},
		{name: "diagram set version not found", in: generationapi.ErrGenerationDiagramSetVersionNotFound, want: ErrArtifactRevisionDiagramSetVersionNotFound},
		{name: "source job not found", in: generationapi.ErrGenerationSourceJobNotFound, want: ErrArtifactRevisionSourceJobNotFound},
		{name: "source job not successful", in: generationapi.ErrGenerationSourceJobNotSuccessful, want: ErrArtifactRevisionSourceJobNotSuccessful},
		{name: "source job required", in: generationapi.ErrGenerationSourceJobRequired, want: ErrArtifactRevisionSourceJobRequired},
		{name: "source fingerprint missing", in: generationapi.ErrGenerationSourceFingerprintMissing, want: ErrArtifactRevisionSourceFingerprintMissing},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			creator := NewGenerationRevisionRunCreator(&fakeRevisionRunCreator{err: tt.in})

			_, err := creator.CreateRevisionRunFromArtifact(uuid.New(), uuid.New(), "")
			if !errors.Is(err, tt.want) {
				t.Fatalf("err = %v, want %v", err, tt.want)
			}
		})
	}
}

func TestArtifactRevisionErrorResponseMapsArtifactErrors(t *testing.T) {
	tests := []struct {
		name       string
		err        error
		wantStatus int
		wantError  string
	}{
		{name: "not authorized", err: ErrArtifactNotAuthorized, wantStatus: http.StatusForbidden, wantError: "Access denied"},
		{name: "artifact not found", err: ErrArtifactNotFound, wantStatus: http.StatusNotFound, wantError: "Artifact not found"},
		{name: "diagram set not found", err: ErrArtifactRevisionDiagramSetNotFound, wantStatus: http.StatusNotFound, wantError: "Diagram set not found"},
		{name: "diagram set version not found", err: ErrArtifactRevisionDiagramSetVersionNotFound, wantStatus: http.StatusNotFound, wantError: "Diagram set version not found"},
		{name: "source job not found", err: ErrArtifactRevisionSourceJobNotFound, wantStatus: http.StatusNotFound, wantError: "Source analysis job not found"},
		{name: "source job not successful", err: ErrArtifactRevisionSourceJobNotSuccessful, wantStatus: http.StatusConflict, wantError: "Source analysis job must still be successful before creating a revision"},
		{name: "source job required", err: ErrArtifactRevisionSourceJobRequired, wantStatus: http.StatusConflict, wantError: "A successful source analysis job is required before creating a revision"},
		{name: "source fingerprint missing", err: ErrArtifactRevisionSourceFingerprintMissing, wantStatus: http.StatusConflict, wantError: "Selected source analysis job does not contain a source fingerprint"},
		{name: "unknown", err: errors.New("boom"), wantStatus: http.StatusInternalServerError, wantError: "Failed to create artifact revision"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			status, response := artifactRevisionErrorResponse(tt.err)
			if status != tt.wantStatus || response.Error != tt.wantError {
				t.Fatalf("status/response = %d/%q, want %d/%q", status, response.Error, tt.wantStatus, tt.wantError)
			}
		})
	}
}

func TestArtifactRevisionRunResponseMatchesGenerationJSON(t *testing.T) {
	now := time.Date(2026, 6, 24, 16, 49, 0, 0, time.UTC)
	startedAt := now.Add(-2 * time.Minute)
	completedAt := now.Add(-time.Minute)
	updatedAt := now.Add(time.Minute)
	sourceJobID := uuid.New()
	diagramSetID := uuid.New()
	diagramSetVersionID := uuid.New()
	slug := "architecture-overview"
	run := models.GenerationRun{
		ID:                   uuid.New(),
		ProjectID:            uuid.New(),
		RequestedBy:          uuid.New(),
		Mode:                 "revise",
		TargetKind:           "diagram",
		Status:               "pending",
		DiagramSetID:         diagramSetID,
		DiagramSetVersionID:  diagramSetVersionID,
		ReferenceDocumentIDs: `["doc-a","doc-b"]`,
		SourceJobID:          &sourceJobID,
		SourceFingerprint:    "abc123",
		ModelProvider:        "deepseek",
		ModelName:            "deepseek-chat",
		OutputLanguage:       "zh",
		RequestConfig:        `{"revision":true}`,
		ContextPlan:          `{"steps":["read","revise"]}`,
		ErrorMessage:         "queued",
		StartedAt:            &startedAt,
		CompletedAt:          &completedAt,
		CreatedAt:            now,
		UpdatedAt:            updatedAt,
		DiagramSet: models.DiagramSet{
			ID:     diagramSetID,
			Name:   "Architecture Overview",
			Slug:   &slug,
			Engine: "mermaid",
		},
		DiagramSetVersion: models.DiagramSetVersion{
			ID:        diagramSetVersionID,
			VersionNo: 3,
			Title:     "Current system map",
		},
		SourceJob: &models.Job{
			ID:          sourceJobID,
			Status:      models.JobStatusSuccess,
			Language:    "go",
			CommitHash:  "abc123",
			CompletedAt: &completedAt,
		},
	}

	got := mustJSONMap(t, ToArtifactRevisionRunResponse(&run))
	want := mustJSONMap(t, generationapi.ToGenerationRunResponse(&run))
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("artifact revision response JSON = %#v, want %#v", got, want)
	}
}

func mustJSONMap(t *testing.T, value any) map[string]any {
	t.Helper()
	raw, err := json.Marshal(value)
	if err != nil {
		t.Fatalf("marshal json: %v", err)
	}
	var out map[string]any
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatalf("unmarshal json: %v", err)
	}
	return out
}

type fakeArtifactObjectReader struct {
	contentByKey map[string][]byte
	calls        []string
	err          error
}

func (f *fakeArtifactObjectReader) ReadArtifactObject(ctx context.Context, objectKey string) ([]byte, error) {
	f.calls = append(f.calls, objectKey)
	if f.err != nil {
		return nil, f.err
	}
	body := f.contentByKey[objectKey]
	return append([]byte(nil), body...), nil
}

func insertDownloadArtifactFixture(t *testing.T, db *gorm.DB, userID uuid.UUID, configure func(*models.GenerationArtifact)) uuid.UUID {
	t.Helper()
	projectID := uuid.New()
	artifactID := uuid.New()
	now := time.Now().UTC()

	if err := db.Create(&models.Project{
		ID:         projectID,
		OwnerID:    userID,
		Name:       "Code Scalpel",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeGitURL,
		CreatedAt:  now,
		UpdatedAt:  now,
	}).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}

	artifact := models.GenerationArtifact{
		ID:              artifactID,
		GenerationRunID: uuid.New(),
		ProjectID:       projectID,
		ArtifactType:    "markdown",
		Engine:          "markdown",
		Title:           "Design Notes",
		Status:          "draft",
		RenderedMeta:    `{}`,
		VersionNo:       2,
		CreatedBy:       userID,
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	configure(&artifact)
	if err := db.Create(&artifact).Error; err != nil {
		t.Fatalf("insert artifact: %v", err)
	}

	return artifactID
}

func TestDownloadArtifactReadsObjectKeyThroughReader(t *testing.T) {
	db := newArtifactAPITestDB(t)
	userID := uuid.New()
	artifactID := insertDownloadArtifactFixture(t, db, userID, func(artifact *models.GenerationArtifact) {
		artifact.ObjectKey = "artifacts/design.md"
	})
	reader := &fakeArtifactObjectReader{
		contentByKey: map[string][]byte{
			"artifacts/design.md": []byte("object body"),
		},
	}

	filename, contentType, body, err := NewService(NewGormRepository(db), nil, reader).DownloadArtifact(context.Background(), artifactID, userID)
	if err != nil {
		t.Fatalf("DownloadArtifact: %v", err)
	}
	if filename != "design-notes-v2.md" {
		t.Fatalf("filename = %q, want design-notes-v2.md", filename)
	}
	if contentType != "text/markdown; charset=utf-8" {
		t.Fatalf("content type = %q, want text/markdown", contentType)
	}
	if string(body) != "object body" {
		t.Fatalf("body = %q, want object body", string(body))
	}
	if len(reader.calls) != 1 || reader.calls[0] != "artifacts/design.md" {
		t.Fatalf("reader calls = %#v, want artifacts/design.md", reader.calls)
	}
}

func TestDownloadArtifactRequiresReaderForObjectKey(t *testing.T) {
	db := newArtifactAPITestDB(t)
	userID := uuid.New()
	artifactID := insertDownloadArtifactFixture(t, db, userID, func(artifact *models.GenerationArtifact) {
		artifact.ObjectKey = "artifacts/design.md"
	})

	_, _, _, err := NewService(NewGormRepository(db), nil, nil).DownloadArtifact(context.Background(), artifactID, userID)
	if !errors.Is(err, ErrArtifactContentMissing) {
		t.Fatalf("DownloadArtifact err = %v, want ErrArtifactContentMissing", err)
	}
}

func TestDownloadArtifactPrefersInlineContent(t *testing.T) {
	db := newArtifactAPITestDB(t)
	userID := uuid.New()
	artifactID := insertDownloadArtifactFixture(t, db, userID, func(artifact *models.GenerationArtifact) {
		artifact.InlineContent = "inline body"
		artifact.ObjectKey = "artifacts/design.md"
	})
	reader := &fakeArtifactObjectReader{
		contentByKey: map[string][]byte{
			"artifacts/design.md": []byte("object body"),
		},
	}

	_, _, body, err := NewService(NewGormRepository(db), nil, reader).DownloadArtifact(context.Background(), artifactID, userID)
	if err != nil {
		t.Fatalf("DownloadArtifact: %v", err)
	}
	if string(body) != "inline body" {
		t.Fatalf("body = %q, want inline body", string(body))
	}
	if len(reader.calls) != 0 {
		t.Fatalf("reader calls = %#v, want none", reader.calls)
	}
}

type fakeGraphLayoutStatusProvider struct {
	graphVersion  string
	layoutVersion string
	err           error
}

func (f fakeGraphLayoutStatusProvider) GetLayoutCommunities(ctx context.Context, projectID, userID uuid.UUID) (*graphapi.LayoutCommunitiesResponse, error) {
	if f.err != nil {
		return nil, f.err
	}
	return &graphapi.LayoutCommunitiesResponse{
		GraphVersion:  f.graphVersion,
		LayoutVersion: f.layoutVersion,
	}, nil
}

func TestGetProductStatusReturnsOverviewItems(t *testing.T) {
	db := newArtifactAPITestDB(t)
	userID := uuid.New()
	projectID := uuid.New()
	now := time.Now().UTC()
	if err := db.Create(&models.Project{
		ID:         projectID,
		OwnerID:    userID,
		Name:       "Code Scalpel",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeGitURL,
		CreatedAt:  now,
		UpdatedAt:  now,
	}).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
	analysisJob := models.Job{
		ID:          uuid.New(),
		ProjectID:   projectID,
		Status:      models.JobStatusSuccess,
		JobType:     models.JobTypeCodeAnalysis,
		Language:    "go",
		CompletedAt: &now,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if err := db.Create(&analysisJob).Error; err != nil {
		t.Fatalf("insert job: %v", err)
	}
	if err := db.Create(&models.AnalysisRun{
		ID:               uuid.New(),
		ProjectID:        projectID,
		JobID:            analysisJob.ID,
		SourceVersion:    "src",
		GraphWriteStatus: models.AnalysisRunGraphWriteStatusCompleted,
		StartedAt:        now,
		CompletedAt:      &now,
		CreatedAt:        now,
		UpdatedAt:        now,
	}).Error; err != nil {
		t.Fatalf("insert analysis run: %v", err)
	}
	runs := []models.ArtifactRun{
		{ID: uuid.New(), ProjectID: projectID, AnalysisVersion: analysisJob.ID.String(), Track: models.ArtifactTrackEnrich, Status: models.ArtifactRunStatusFailed, ErrorMessage: "neo4j unavailable", ArtifactMeta: `{}`, CreatedAt: now, UpdatedAt: now},
		{ID: uuid.New(), ProjectID: projectID, AnalysisVersion: analysisJob.ID.String(), Track: models.ArtifactTrackProfile, Status: models.ArtifactRunStatusSucceeded, ArtifactMeta: `{}`, CreatedAt: now, UpdatedAt: now},
		{ID: uuid.New(), ProjectID: projectID, AnalysisVersion: analysisJob.ID.String(), Track: models.ArtifactTrackLexicon, Status: models.ArtifactRunStatusRunning, ArtifactMeta: `{}`, CreatedAt: now, UpdatedAt: now},
		{ID: uuid.New(), ProjectID: projectID, AnalysisVersion: analysisJob.ID.String(), Track: models.ArtifactTrackDiagram, Status: models.ArtifactRunStatusFailed, ErrorMessage: "provider down", ArtifactMeta: `{}`, CreatedAt: now, UpdatedAt: now},
	}
	if err := db.Create(&runs).Error; err != nil {
		t.Fatalf("insert runs: %v", err)
	}

	got, err := NewService(NewGormRepository(db), nil, nil).
		WithGraphLayoutStatusProvider(fakeGraphLayoutStatusProvider{graphVersion: "v2", layoutVersion: "v1"}).
		GetProductStatus(context.Background(), projectID, userID)
	if err != nil {
		t.Fatalf("GetProductStatus: %v", err)
	}
	if len(got.Items) != 4 {
		t.Fatalf("items len = %d, want 4", len(got.Items))
	}
	if got.Items[0].Key != "knowledge_graph" || got.Items[0].Status != "generating" {
		t.Fatalf("graph item = %#v, want generating knowledge graph", got.Items[0])
	}
	if got.Items[0].GraphVersion != "v2" || got.Items[0].LayoutVersion != "v1" {
		t.Fatalf("graph versions = %q/%q, want v2/v1", got.Items[0].GraphVersion, got.Items[0].LayoutVersion)
	}
	if got.Items[0].Detail == "" || !strings.Contains(got.Items[0].Detail, "语义增强失败") {
		t.Fatalf("graph detail missing enrich failure: %q", got.Items[0].Detail)
	}
	if got.Items[1].Key != "profile" || got.Items[1].Status != "success" {
		t.Fatalf("profile item = %#v, want success", got.Items[1])
	}
	if got.Items[2].Key != "lexicon" || got.Items[2].Status != "generating" || got.Items[2].CanRerun {
		t.Fatalf("lexicon item = %#v, want generating and not rerunnable", got.Items[2])
	}
	if got.Items[3].Key != "diagram" || got.Items[3].Status != "failed" || got.Items[3].ErrorMessage != "provider down" {
		t.Fatalf("diagram item = %#v, want failed provider down", got.Items[3])
	}
}

func TestGetProductStatusFailsWhenLatestAnalysisFailed(t *testing.T) {
	db := newArtifactAPITestDB(t)
	userID := uuid.New()
	projectID := uuid.New()
	now := time.Now().UTC()
	if err := db.Create(&models.Project{ID: projectID, OwnerID: userID, Name: "Code Scalpel", Visibility: models.VisibilityPrivate, SourceType: models.SourceTypeGitURL, CreatedAt: now, UpdatedAt: now}).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
	if err := db.Create(&models.Job{
		ID:           uuid.New(),
		ProjectID:    projectID,
		Status:       models.JobStatusFailed,
		JobType:      models.JobTypeCodeAnalysis,
		Language:     "go",
		ErrorMessage: "parse failed",
		CreatedAt:    now,
		UpdatedAt:    now,
	}).Error; err != nil {
		t.Fatalf("insert job: %v", err)
	}

	got, err := NewService(NewGormRepository(db), nil, nil).GetProductStatus(context.Background(), projectID, userID)
	if err != nil {
		t.Fatalf("GetProductStatus: %v", err)
	}
	if got.Items[0].Status != "failed" || got.Items[0].ErrorMessage != "parse failed" {
		t.Fatalf("graph item = %#v, want failed parse failed", got.Items[0])
	}
}

func TestListLexiconRejectsUnauthorizedProject(t *testing.T) {
	db := newArtifactAPITestDB(t)
	projectID := uuid.New()
	if err := db.Create(&models.Project{
		ID:         projectID,
		OwnerID:    uuid.New(),
		Name:       "Private",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeGitURL,
		CreatedAt:  time.Now().UTC(),
		UpdatedAt:  time.Now().UTC(),
	}).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
	_, err := NewService(NewGormRepository(db), nil, nil).ListLexicon(projectID, uuid.New(), ListLexiconFilter{})
	if err != ErrArtifactNotAuthorized {
		t.Fatalf("err = %v, want ErrArtifactNotAuthorized", err)
	}
}

type fakeTrackRerunner struct {
	called          bool
	analysisVersion string
	track           models.ArtifactTrack
	run             models.ArtifactRun
}

func (f *fakeTrackRerunner) RerunTrack(ctx context.Context, projectID uuid.UUID, analysisVersion string, track models.ArtifactTrack) (models.ArtifactRun, bool, error) {
	f.called = true
	f.analysisVersion = analysisVersion
	f.track = track
	if f.run.ID == uuid.Nil {
		f.run = models.ArtifactRun{
			ID:              uuid.New(),
			ProjectID:       projectID,
			AnalysisVersion: analysisVersion,
			Track:           track,
			Status:          models.ArtifactRunStatusPending,
			ArtifactMeta:    `{}`,
			UpdatedAt:       time.Now().UTC(),
		}
	}
	return f.run, true, nil
}

func TestRerunTrackUsesLatestSuccessfulAnalysisJob(t *testing.T) {
	db := newArtifactAPITestDB(t)
	userID := uuid.New()
	projectID := uuid.New()
	now := time.Now().UTC()
	if err := db.Create(&models.Project{
		ID:         projectID,
		OwnerID:    userID,
		Name:       "Code Scalpel",
		Visibility: models.VisibilityPrivate,
		SourceType: models.SourceTypeGitURL,
		CreatedAt:  now,
		UpdatedAt:  now,
	}).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
	olderDone := now.Add(-time.Hour)
	newerDone := now
	older := models.Job{ID: uuid.New(), ProjectID: projectID, Status: models.JobStatusSuccess, JobType: models.JobTypeCodeAnalysis, Language: "go", CompletedAt: &olderDone, CreatedAt: olderDone, UpdatedAt: olderDone}
	newer := models.Job{ID: uuid.New(), ProjectID: projectID, Status: models.JobStatusSuccess, JobType: models.JobTypeCodeAnalysis, Language: "go", CompletedAt: &newerDone, CreatedAt: newerDone, UpdatedAt: newerDone}
	artifactJob := models.Job{ID: uuid.New(), ProjectID: projectID, Status: models.JobStatusSuccess, JobType: models.JobTypeArtifactProfile, Language: "generation", CompletedAt: &newerDone, CreatedAt: newerDone.Add(time.Minute), UpdatedAt: newerDone.Add(time.Minute)}
	if err := db.Create(&[]models.Job{older, newer, artifactJob}).Error; err != nil {
		t.Fatalf("insert jobs: %v", err)
	}

	rerunner := &fakeTrackRerunner{}
	resp, dispatched, err := NewService(NewGormRepository(db), nil, nil).WithOrchestrator(rerunner).RerunTrack(context.Background(), projectID, userID, "profile")
	if err != nil {
		t.Fatalf("RerunTrack: %v", err)
	}
	if !dispatched || resp == nil {
		t.Fatalf("expected dispatched response")
	}
	if !rerunner.called || rerunner.analysisVersion != newer.ID.String() || rerunner.track != models.ArtifactTrackProfile {
		t.Fatalf("rerunner called=%v version=%q track=%q, want %s/profile", rerunner.called, rerunner.analysisVersion, rerunner.track, newer.ID)
	}
}

func TestRerunTrackRejectsInFlightRun(t *testing.T) {
	db := newArtifactAPITestDB(t)
	userID := uuid.New()
	projectID := uuid.New()
	now := time.Now().UTC()
	if err := db.Create(&models.Project{ID: projectID, OwnerID: userID, Name: "Code Scalpel", Visibility: models.VisibilityPrivate, SourceType: models.SourceTypeGitURL, CreatedAt: now, UpdatedAt: now}).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
	analysisJob := models.Job{ID: uuid.New(), ProjectID: projectID, Status: models.JobStatusSuccess, JobType: models.JobTypeCodeAnalysis, Language: "go", CompletedAt: &now, CreatedAt: now, UpdatedAt: now}
	if err := db.Create(&analysisJob).Error; err != nil {
		t.Fatalf("insert job: %v", err)
	}
	if err := db.Create(&models.ArtifactRun{
		ID:              uuid.New(),
		ProjectID:       projectID,
		AnalysisVersion: analysisJob.ID.String(),
		Track:           models.ArtifactTrackProfile,
		Status:          models.ArtifactRunStatusRunning,
		ArtifactMeta:    `{}`,
		CreatedAt:       now,
		UpdatedAt:       now,
	}).Error; err != nil {
		t.Fatalf("insert run: %v", err)
	}
	rerunner := &fakeTrackRerunner{}
	_, _, err := NewService(NewGormRepository(db), nil, nil).WithOrchestrator(rerunner).RerunTrack(context.Background(), projectID, userID, "profile")
	if err != ErrRerunInFlight {
		t.Fatalf("err = %v, want ErrRerunInFlight", err)
	}
	if rerunner.called {
		t.Fatalf("rerunner should not be called for in-flight run")
	}
}

func TestRerunTrackRejectsNonOwner(t *testing.T) {
	db := newArtifactAPITestDB(t)
	ownerID := uuid.New()
	projectID := uuid.New()
	now := time.Now().UTC()
	if err := db.Create(&models.Project{ID: projectID, OwnerID: ownerID, Name: "Code Scalpel", Visibility: models.VisibilityPrivate, SourceType: models.SourceTypeGitURL, CreatedAt: now, UpdatedAt: now}).Error; err != nil {
		t.Fatalf("insert project: %v", err)
	}
	_, _, err := NewService(NewGormRepository(db), nil, nil).WithOrchestrator(&fakeTrackRerunner{}).RerunTrack(context.Background(), projectID, uuid.New(), "profile")
	if err != ErrArtifactNotAuthorized {
		t.Fatalf("err = %v, want ErrArtifactNotAuthorized", err)
	}
}
