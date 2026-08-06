package studio

import (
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

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	"github.com/quboliu/code-scalpel/backend/pkg/api/doccollection"
	"github.com/quboliu/code-scalpel/backend/pkg/api/label"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

func TestListAssetsHandlerOwnerScopeFiltersSearchAndPagination(t *testing.T) {
	gin.SetMode(gin.TestMode)

	db := newStudioTestDB(t)
	userA := uuid.New()
	userB := uuid.New()
	fixtures := seedStudioAssets(t, db, userA, userB)

	handler := NewHandler(NewService(
		NewDiagramSetAssetLister(diagramset.NewService(diagramset.NewGormRepository(db))),
		NewDocumentAssetLister(doccollection.NewService(doccollection.NewGormRepository(db))),
		NewLabelAssetIndex(label.NewService(label.NewGormRepository(db))),
	))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), studioTestAuth(userA))

	all := requestStudioAssets(t, router, "/api/v1/studio/assets")
	if all.Total != 4 {
		t.Fatalf("total = %d, want 4 owner assets", all.Total)
	}
	if len(all.Items) != 4 {
		t.Fatalf("items len = %d, want 4", len(all.Items))
	}
	assertHasAsset(t, all, fixtures.userADiagramPublished, "diagram", "published", true)
	assertHasAsset(t, all, fixtures.userADiagramDraft, "diagram", "draft", true)
	assertHasAsset(t, all, fixtures.userADocumentPublished, "doc", "published", true)
	assertHasAsset(t, all, fixtures.userADocumentDraft, "doc", "draft", true)
	assertMissingAsset(t, all, fixtures.userBDiagram)
	assertMissingAsset(t, all, fixtures.userBDocument)
	assertMissingAsset(t, all, fixtures.builtinDiagram)
	assertMissingAsset(t, all, fixtures.userAArchivedDocument)
	assertMissingAsset(t, all, fixtures.userACreatedInBCollection)

	if got := all.Items[0].ID; got != fixtures.userADocumentDraft.String() {
		t.Fatalf("first item id = %s, want newest asset %s", got, fixtures.userADocumentDraft)
	}

	diagrams := requestStudioAssets(t, router, "/api/v1/studio/assets?type=diagram")
	if diagrams.Total != 2 {
		t.Fatalf("diagram total = %d, want 2", diagrams.Total)
	}
	for _, item := range diagrams.Items {
		if item.Kind != "diagram" {
			t.Fatalf("type=diagram returned kind %q", item.Kind)
		}
		if item.Engine == "" {
			t.Fatalf("diagram item %s engine is empty", item.ID)
		}
	}

	publishedDocs := requestStudioAssets(t, router, "/api/v1/studio/assets?type=doc&status=published")
	if publishedDocs.Total != 1 || publishedDocs.Items[0].ID != fixtures.userADocumentPublished.String() {
		t.Fatalf("published doc response = %+v, want only %s", publishedDocs, fixtures.userADocumentPublished)
	}
	if publishedDocs.Items[0].Engine != "" {
		t.Fatalf("doc engine = %q, want empty", publishedDocs.Items[0].Engine)
	}

	drafts := requestStudioAssets(t, router, "/api/v1/studio/assets?status=draft")
	if drafts.Total != 2 {
		t.Fatalf("draft total = %d, want 2", drafts.Total)
	}
	assertHasAsset(t, drafts, fixtures.userADiagramDraft, "diagram", "draft", true)
	assertHasAsset(t, drafts, fixtures.userADocumentDraft, "doc", "draft", true)

	search := requestStudioAssets(t, router, "/api/v1/studio/assets?q=roadmap")
	if search.Total != 1 || search.Items[0].ID != fixtures.userADocumentDraft.String() {
		t.Fatalf("search response = %+v, want roadmap draft doc", search)
	}

	page2 := requestStudioAssets(t, router, "/api/v1/studio/assets?page=2&page_size=2")
	if page2.Total != 4 || page2.Page != 2 || page2.PageSize != 2 || len(page2.Items) != 2 {
		t.Fatalf("page2 response = %+v, want total=4 page=2 page_size=2 len=2", page2)
	}

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/v1/studio/assets?type=space", nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid type status = %d, want 400", rec.Code)
	}
}

type studioFixtures struct {
	userADiagramPublished     uuid.UUID
	userADiagramDraft         uuid.UUID
	userBDiagram              uuid.UUID
	builtinDiagram            uuid.UUID
	userADocumentPublished    uuid.UUID
	userADocumentDraft        uuid.UUID
	userBDocument             uuid.UUID
	userAArchivedDocument     uuid.UUID
	userACreatedInBCollection uuid.UUID
}

func newStudioTestDB(t *testing.T) *gorm.DB {
	t.Helper()

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}

	stmts := []string{
		`CREATE TABLE diagram_sets (
			id text primary key,
			name text not null,
			engine text not null,
			source text not null,
			description text,
			thumbnail text,
			thumbnail_status text not null,
			author text,
			source_kind text not null,
			summary text,
			slug text,
			status text,
			owner_id text,
			category_id text,
			latest_version_no integer,
			published_version_id text,
			visibility text not null default 'private',
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE diagram_set_versions (
			id text primary key,
			diagram_set_id text not null,
			version_no integer not null,
			title text,
			system_prompt text not null default '',
			instruction_prompt text not null default '',
			content_schema text not null default '{}',
			template_body text not null,
			content_json text,
			theme_config text not null default '{}',
			validation_rules text not null default '{}',
			is_default boolean,
			created_by text,
			created_at datetime,
			unique (diagram_set_id, version_no)
		)`,
		`CREATE TABLE document_collections (
			id text primary key,
			owner_id text not null,
			name text not null,
			slug text not null,
			icon text,
			description text,
			visibility text,
			sort_order integer,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE documents (
			id text primary key,
			collection_id text not null,
			parent_id text,
			created_by text not null,
			owner_id text not null default '',
			visibility text not null default 'private',
			title text not null,
			tags text,
			content text,
			markdown text,
			framework text,
			attachments text,
			current_revision_id text,
			published_revision_id text,
			sort_order integer,
			word_count integer,
			is_archived boolean,
			is_pinned boolean,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_revisions (
			id text primary key,
			document_id text not null,
			parent_revision_id text,
			markdown_snapshot text,
			content_snapshot text,
			patch_json text,
			session_id text,
			proposal_id text,
			document_template_version_id text,
			source_project_ids text,
			diagram_usages text,
			change_kind text,
			apply_mode text,
			summary text,
			created_by text not null,
			created_at datetime
		)`,
		// Studio S7 label tables (so decorateLabels queries resolve).
		`CREATE TABLE studio_labels (
			id text primary key,
			owner_id text not null,
			name text not null,
			color text,
			created_at datetime,
			updated_at datetime,
			unique (owner_id, name)
		)`,
		`CREATE TABLE label_diagram_sets (
			label_id text not null,
			diagram_set_id text not null,
			created_at datetime,
			primary key (label_id, diagram_set_id)
		)`,
		`CREATE TABLE label_documents (
			label_id text not null,
			document_id text not null,
			created_at datetime,
			primary key (label_id, document_id)
		)`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create schema: %v", err)
		}
	}
	return db
}

func seedStudioAssets(t *testing.T, db *gorm.DB, userA, userB uuid.UUID) studioFixtures {
	t.Helper()

	base := time.Date(2026, 6, 1, 12, 0, 0, 0, time.UTC)
	collectionA := uuid.New()
	collectionB := uuid.New()
	insertStudioCollection(t, db, collectionA, userA, "default-a")
	insertStudioCollection(t, db, collectionB, userB, "default-b")

	fixtures := studioFixtures{
		userADiagramPublished:     uuid.New(),
		userADiagramDraft:         uuid.New(),
		userBDiagram:              uuid.New(),
		builtinDiagram:            uuid.New(),
		userADocumentPublished:    uuid.New(),
		userADocumentDraft:        uuid.New(),
		userBDocument:             uuid.New(),
		userAArchivedDocument:     uuid.New(),
		userACreatedInBCollection: uuid.New(),
	}

	insertStudioDiagram(t, db, fixtures.userADiagramPublished, &userA, models.DiagramSourceUser, "Published Flow", "flowchart TD\nA-->B\nB-->C", true, "flowchart TD\nA-->B", base.Add(time.Hour), base.Add(3*time.Hour))
	insertStudioDiagram(t, db, fixtures.userADiagramDraft, &userA, models.DiagramSourceUser, "Draft Flow", "flowchart TD\nA-->B", false, "", base, base.Add(time.Hour))
	insertStudioDiagram(t, db, fixtures.userBDiagram, &userB, models.DiagramSourceUser, "Other User Flow", "flowchart TD\nX-->Y", true, "flowchart TD\nX-->Y", base, base.Add(5*time.Hour))
	insertStudioDiagram(t, db, fixtures.builtinDiagram, nil, models.DiagramSourceBuiltin, "Builtin Flow", "flowchart TD\nB-->I", false, "", base, base.Add(6*time.Hour))

	insertStudioDocument(t, db, fixtures.userADocumentPublished, collectionA, userA, userA, "Published Article", "# Published v2", true, "# Published v1", false, base.Add(time.Hour), base.Add(2*time.Hour))
	insertStudioDocument(t, db, fixtures.userADocumentDraft, collectionA, userA, userA, "Roadmap Draft", "# Roadmap", false, "", false, base.Add(2*time.Hour), base.Add(4*time.Hour))
	insertStudioDocument(t, db, fixtures.userBDocument, collectionB, userB, userB, "Other User Article", "# Other", true, "# Other", false, base, base.Add(5*time.Hour))
	insertStudioDocument(t, db, fixtures.userAArchivedDocument, collectionA, userA, userA, "Archived Draft", "# Archived", false, "", true, base, base.Add(6*time.Hour))
	insertStudioDocument(t, db, fixtures.userACreatedInBCollection, collectionB, userA, userB, "Wrong Collection Owner", "# Wrong", false, "", false, base, base.Add(7*time.Hour))

	return fixtures
}

func insertStudioCollection(t *testing.T, db *gorm.DB, id, ownerID uuid.UUID, slug string) {
	t.Helper()
	if err := db.Exec(
		`INSERT INTO document_collections (id, owner_id, name, slug, visibility, sort_order, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(), ownerID.String(), "test collection", slug, "private", 0, time.Now().UTC(), time.Now().UTC(),
	).Error; err != nil {
		t.Fatalf("insert collection: %v", err)
	}
}

func insertStudioDiagram(t *testing.T, db *gorm.DB, id uuid.UUID, ownerID *uuid.UUID, sourceKind models.DiagramSourceKind, name, source string, published bool, publishedSource string, createdAt, updatedAt time.Time) {
	t.Helper()

	var owner any
	if ownerID != nil {
		owner = ownerID.String()
	}
	var publishedVersionID any
	visibility := "private"
	versionID := uuid.New().String()
	if published {
		publishedVersionID = versionID
		visibility = "public"
	}
	if err := db.Exec(
		`INSERT INTO diagram_sets (
			id, name, engine, source, description, thumbnail, thumbnail_status, author,
			source_kind, status, owner_id, latest_version_no, published_version_id, visibility, created_at, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(), name, "mermaid", source, "", "", string(models.ThumbnailPending), "", string(sourceKind),
		"active", owner, 1, publishedVersionID, visibility, createdAt, updatedAt,
	).Error; err != nil {
		t.Fatalf("insert diagram: %v", err)
	}

	if published {
		if err := db.Exec(
			`INSERT INTO diagram_set_versions (
				id, diagram_set_id, version_no, title, system_prompt, instruction_prompt, content_schema,
				template_body, theme_config, validation_rules, is_default, created_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			versionID, id.String(), 1, "v1", "", "", "{}", publishedSource, "{}", "{}", true, createdAt,
		).Error; err != nil {
			t.Fatalf("insert diagram version: %v", err)
		}
	}
}

func insertStudioDocument(t *testing.T, db *gorm.DB, id, collectionID, createdBy, ownerID uuid.UUID, title, markdown string, published bool, publishedMarkdown string, archived bool, createdAt, updatedAt time.Time) {
	t.Helper()

	var publishedRevisionID any
	revisionID := uuid.New()
	if published {
		publishedRevisionID = revisionID.String()
	}
	if err := db.Exec(
		`INSERT INTO documents (
			id, collection_id, created_by, owner_id, visibility, title, tags, content, markdown, framework, attachments,
			published_revision_id, sort_order, word_count, is_archived, is_pinned, created_at, updated_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(), collectionID.String(), createdBy.String(), ownerID.String(),
		map[bool]string{true: "public", false: "private"}[publishedRevisionID != nil], title, "[]", "{}", markdown, "", "{}",
		publishedRevisionID, 0, len(markdown), archived, false, createdAt, updatedAt,
	).Error; err != nil {
		t.Fatalf("insert document: %v", err)
	}

	if published {
		if err := db.Exec(
			`INSERT INTO document_revisions (
				id, document_id, markdown_snapshot, content_snapshot, patch_json, source_project_ids,
				diagram_usages, change_kind, apply_mode, summary, created_by, created_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			revisionID.String(), id.String(), publishedMarkdown, "{}", "{}", "[]", "[]",
			models.DocumentRevisionChangeManual, models.DocumentApplyModeConfirm, "published", createdBy.String(), createdAt,
		).Error; err != nil {
			t.Fatalf("insert document revision: %v", err)
		}
	}
}

func studioTestAuth(userID uuid.UUID) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Set(middleware.ContextKeyUserID, userID)
		c.Next()
	}
}

func requestStudioAssets(t *testing.T, router http.Handler, target string) ListAssetsResponse {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, target, nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("%s status = %d, body = %s", target, rec.Code, rec.Body.String())
	}
	var resp ListAssetsResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	return resp
}

func assertHasAsset(t *testing.T, resp ListAssetsResponse, id uuid.UUID, kind, status string, hasUnpublishedChanges bool) {
	t.Helper()
	for _, item := range resp.Items {
		if item.ID != id.String() {
			continue
		}
		if item.Kind != kind || item.Status != status || item.HasUnpublishedChanges != hasUnpublishedChanges {
			t.Fatalf("asset %s = %+v, want kind=%s status=%s has_unpublished_changes=%v", id, item, kind, status, hasUnpublishedChanges)
		}
		return
	}
	t.Fatalf("asset %s missing from response %+v", id, resp)
}

func assertMissingAsset(t *testing.T, resp ListAssetsResponse, id uuid.UUID) {
	t.Helper()
	for _, item := range resp.Items {
		if item.ID == id.String() {
			t.Fatalf("asset %s unexpectedly present in response %+v", id, resp)
		}
	}
}
