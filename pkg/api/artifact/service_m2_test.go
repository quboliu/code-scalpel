package artifact

import (
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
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
			created_at datetime,
			updated_at datetime,
			deleted_at datetime
		)
	`)
	mustExecArtifactTest(t, db, `
		CREATE TABLE lexicon_terms (
			id text PRIMARY KEY,
			project_id text NOT NULL,
			analysis_version text NOT NULL,
			scope text NOT NULL,
			scope_ref text NOT NULL,
			term text NOT NULL,
			definition text NOT NULL,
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
			Scope:            models.LexiconScopeModule,
			ScopeRef:         "pkg/artifact",
			Term:             "ArtifactRun",
			Definition:       "四轨产物运行记录",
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
			Scope:            models.LexiconScopeFile,
			ScopeRef:         "pkg/api/router.go",
			Term:             "Router",
			Definition:       "HTTP 路由注册",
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
		ArtifactMeta:    `{"files":{"markdown":{"space_item_id":"11111111-1111-1111-1111-111111111111","path":"artifacts/analysis-1/lexicon/lexicon.md","mime_type":"text/markdown","size":123},"csv":{"space_item_id":"22222222-2222-2222-2222-222222222222","path":"artifacts/analysis-1/lexicon/lexicon.csv","mime_type":"text/csv","size":45}}}`,
		CreatedAt:       now,
		UpdatedAt:       now,
		FinishedAt:      &now,
	}).Error; err != nil {
		t.Fatalf("insert run: %v", err)
	}

	got, err := NewService(db, nil, nil).ListLexicon(projectID, userID, ListLexiconFilter{
		AnalysisVersion: "analysis-1",
		Domain:          "artifact",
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
	if got.Exports.Markdown == nil || got.Exports.CSV == nil {
		t.Fatalf("exports missing: %#v", got.Exports)
	}
	if got.Exports.CSV.Path != "artifacts/analysis-1/lexicon/lexicon.csv" {
		t.Fatalf("csv path = %q", got.Exports.CSV.Path)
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

	got, err := NewService(db, nil, nil).GetArtifactRuns(projectID, userID, "analysis-2")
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
	_, err := NewService(db, nil, nil).ListLexicon(projectID, uuid.New(), ListLexiconFilter{})
	if err != ErrArtifactNotAuthorized {
		t.Fatalf("err = %v, want ErrArtifactNotAuthorized", err)
	}
}
