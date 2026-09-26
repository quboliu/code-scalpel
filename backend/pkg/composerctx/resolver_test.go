package composerctx

import (
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestResolverResolveStructuredResult(t *testing.T) {
	db := setupResolverDB(t)
	userID := uuid.New()
	projectID := uuid.New()
	diagramID := uuid.New()
	collectionID := uuid.New()
	documentID := uuid.New()
	fileID := uuid.New()
	revisionID := uuid.New()
	skillID := uuid.New()

	mustExec(t, db, "INSERT INTO projects (id, owner_id, name) VALUES (?, ?, ?)", projectID, userID, "Code Scalpel")
	mustExec(t, db, "INSERT INTO diagram_sets (id, name, source, owner_id, source_kind, visibility) VALUES (?, ?, ?, ?, ?, ?)", diagramID, "Flow", "graph TD;A-->B", userID, models.DiagramSourceUser, models.VisibilityPrivate)
	mustExec(t, db, "INSERT INTO document_collections (id, owner_id) VALUES (?, ?)", collectionID, userID)
	mustExec(t, db, "INSERT INTO documents (id, collection_id, owner_id, title, markdown) VALUES (?, ?, ?, ?, ?)", documentID, collectionID, userID, "Brief", "# Brief")
	mustExec(t, db, "INSERT INTO project_space_revisions (id, content_text) VALUES (?, ?)", revisionID, "space markdown")
	mustExec(t, db, "INSERT INTO project_space_items (id, project_id, owner_id, name, path, item_type, file_kind, current_revision_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", fileID, projectID, userID, "README.md", "/README.md", models.SpaceItemTypeFile, models.SpaceFileKindMarkdown, revisionID)
	mustExec(t, db, "INSERT INTO skills (id, slug, prompt, visibility, owner_id, status) VALUES (?, ?, ?, ?, ?, ?)", skillID, "distill", "Distill the useful parts.", models.SkillVisibilityPublic, nil, models.SkillStatusActive)

	got := NewResolver(db).Resolve(userID, []Reference{
		{Kind: RefKindCodeset, ID: projectID.String(), Label: "repo"},
		{Kind: RefKindDiagramSet, ID: diagramID.String(), Label: "flow"},
		{Kind: RefKindDocument, ID: documentID.String(), Label: "brief"},
		{Kind: RefKindFile, ID: fileID.String(), Label: "readme"},
	}, &CommandInvocation{SkillSlug: "distill"})

	if len(got.Handles) != 1 {
		t.Fatalf("handles len = %d, want 1", len(got.Handles))
	}
	if got.Handles[0].Name != "project_id" || got.Handles[0].Value != projectID.String() {
		t.Fatalf("codeset handle = %#v", got.Handles[0])
	}
	if !contains(got.PlanEffects.SourceProjectIDs, projectID.String()) {
		t.Fatalf("SourceProjectIDs = %#v, want %s", got.PlanEffects.SourceProjectIDs, projectID)
	}
	if !contains(got.PlanEffects.DiagramSetIDs, diagramID.String()) {
		t.Fatalf("DiagramSetIDs = %#v, want %s", got.PlanEffects.DiagramSetIDs, diagramID)
	}
	if got.Command == nil || got.Command.Prompt != "Distill the useful parts." {
		t.Fatalf("command = %#v", got.Command)
	}
	assertInlineBody(t, got, RefKindDiagramSet, "graph TD;A-->B")
	assertInlineBody(t, got, RefKindDocument, "# Brief")
	assertInlineBody(t, got, RefKindFile, "space markdown")
	if len(got.DroppedReferences) != 0 {
		t.Fatalf("DroppedReferences = %#v, want empty", got.DroppedReferences)
	}
}

func TestResolverVisibilityAndPlatformExceptions(t *testing.T) {
	db := setupResolverDB(t)
	userID := uuid.New()
	otherUserID := uuid.New()
	builtinDiagramID := uuid.New()
	otherDiagramID := uuid.New()

	mustExec(t, db, "INSERT INTO diagram_sets (id, name, source, owner_id, source_kind, visibility) VALUES (?, ?, ?, ?, ?, ?)", builtinDiagramID, "Builtin Flow", "flowchart LR", nil, models.DiagramSourceBuiltin, models.VisibilityPublic)
	mustExec(t, db, "INSERT INTO diagram_sets (id, name, source, owner_id, source_kind, visibility) VALUES (?, ?, ?, ?, ?, ?)", otherDiagramID, "Other Flow", "secret", otherUserID, models.DiagramSourceUser, models.VisibilityPrivate)

	got := NewResolver(db).Resolve(userID, []Reference{
		{Kind: RefKindDiagramSet, ID: builtinDiagramID.String()},
		{Kind: RefKindDiagramSet, ID: otherDiagramID.String()},
		{Kind: RefKindSymbol, ID: uuid.NewString()},
		{Kind: RefKindDocument, ID: "not-a-uuid"},
	}, nil)

	assertInlineBody(t, got, RefKindDiagramSet, "flowchart LR")
	assertDropReason(t, got, RefKindDiagramSet, otherDiagramID.String(), DropReasonNotFoundOrNotVisible)
	assertDropReason(t, got, RefKindSymbol, "", DropReasonUnsupportedKind)
	assertDropReason(t, got, RefKindDocument, "not-a-uuid", DropReasonInvalidID)
}

func TestResolverPublicDiagramUsesPublishedSnapshotForOutsider(t *testing.T) {
	db := setupResolverDB(t)
	ownerID := uuid.New()
	outsiderID := uuid.New()
	diagramID := uuid.New()
	publishedID := uuid.New()
	mustExec(t, db, "INSERT INTO diagram_sets (id, name, source, owner_id, source_kind, visibility, published_version_id) VALUES (?, ?, ?, ?, ?, ?, ?)", diagramID, "Flow", "draft-v2-secret", ownerID, models.DiagramSourceUser, models.VisibilityPublic, publishedID)
	mustExec(t, db, "INSERT INTO diagram_set_versions (id, diagram_set_id, template_body) VALUES (?, ?, ?)", publishedID, diagramID, "published-v1")

	outsider := NewResolver(db).Resolve(outsiderID, []Reference{{Kind: RefKindDiagramSet, ID: diagramID.String()}}, nil)
	assertInlineBody(t, outsider, RefKindDiagramSet, "published-v1")
	owner := NewResolver(db).Resolve(ownerID, []Reference{{Kind: RefKindDiagramSet, ID: diagramID.String()}}, nil)
	assertInlineBody(t, owner, RefKindDiagramSet, "draft-v2-secret")
}

func TestResolverPublicDiagramWithoutPublishedSnapshotFailsClosed(t *testing.T) {
	db := setupResolverDB(t)
	diagramID := uuid.New()
	mustExec(t, db, "INSERT INTO diagram_sets (id, name, source, owner_id, source_kind, visibility) VALUES (?, ?, ?, ?, ?, ?)", diagramID, "Flow", "draft-secret", uuid.New(), models.DiagramSourceUser, models.VisibilityPublic)
	got := NewResolver(db).Resolve(uuid.New(), []Reference{{Kind: RefKindDiagramSet, ID: diagramID.String()}}, nil)
	assertDropReason(t, got, RefKindDiagramSet, diagramID.String(), DropReasonNotFoundOrNotVisible)
}

func TestResolverBudgetMetadata(t *testing.T) {
	db := setupResolverDB(t)
	userID := uuid.New()
	collectionID := uuid.New()
	doc1ID := uuid.New()
	doc2ID := uuid.New()
	doc3ID := uuid.New()

	mustExec(t, db, "INSERT INTO document_collections (id, owner_id) VALUES (?, ?)", collectionID, userID)
	mustExec(t, db, "INSERT INTO documents (id, collection_id, owner_id, title, markdown) VALUES (?, ?, ?, ?, ?)", doc1ID, collectionID, userID, "Doc 1", "abcdef")
	mustExec(t, db, "INSERT INTO documents (id, collection_id, owner_id, title, markdown) VALUES (?, ?, ?, ?, ?)", doc2ID, collectionID, userID, "Doc 2", "ghijkl")
	mustExec(t, db, "INSERT INTO documents (id, collection_id, owner_id, title, markdown) VALUES (?, ?, ?, ?, ?)", doc3ID, collectionID, userID, "Doc 3", "mnopqr")

	got := NewResolver(db, WithBudget(4, 6)).Resolve(userID, []Reference{
		{Kind: RefKindDocument, ID: doc1ID.String()},
		{Kind: RefKindDocument, ID: doc2ID.String()},
		{Kind: RefKindDocument, ID: doc3ID.String()},
	}, nil)

	if got.Budget.UsedRunes != 6 || !got.Budget.Exhausted {
		t.Fatalf("Budget = %#v, want used 6 and exhausted", got.Budget)
	}
	if len(got.InlineBlocks) != 3 {
		t.Fatalf("InlineBlocks len = %d, want 3", len(got.InlineBlocks))
	}
	if got.InlineBlocks[0].Body != "abcd" || !got.InlineBlocks[0].Truncated {
		t.Fatalf("first block = %#v", got.InlineBlocks[0])
	}
	if got.InlineBlocks[1].Body != "gh" || !got.InlineBlocks[1].Truncated {
		t.Fatalf("second block = %#v", got.InlineBlocks[1])
	}
	if !got.InlineBlocks[2].Omitted || got.InlineBlocks[2].OmitReason != DropReasonBudgetExhausted {
		t.Fatalf("third block = %#v", got.InlineBlocks[2])
	}
}

func setupResolverDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	stmts := []string{
		`CREATE TABLE projects (id text primary key, owner_id text, name text, deleted_at datetime)`,
		`CREATE TABLE diagram_sets (id text primary key, name text, source text, owner_id text, source_kind text, visibility text default 'private', published_version_id text)`,
		`CREATE TABLE diagram_set_versions (id text primary key, diagram_set_id text, template_body text, ir text)`,
		`CREATE TABLE document_collections (id text primary key, owner_id text, forked_from_id text)`,
		`CREATE TABLE documents (id text primary key, collection_id text, owner_id text, title text, markdown text)`,
		`CREATE TABLE document_templates (id text primary key, name text, visibility text, owner_id text, default_version_id text, published_version_id text, forked_from_id text, status text)`,
		`CREATE TABLE document_template_versions (id text primary key, template_id text, body_markdown text, version_no integer, status text)`,
		`CREATE TABLE skills (id text primary key, slug text, prompt text, visibility text, owner_id text, forked_from_id text, status text)`,
		`CREATE TABLE project_space_items (id text primary key, project_id text, owner_id text, name text, path text, item_type text, file_kind text, current_revision_id text, deleted_at datetime)`,
		`CREATE TABLE project_space_revisions (id text primary key, blob_id text, content_text text, deleted_at datetime)`,
		`CREATE TABLE project_space_blobs (id text primary key, inline_data blob, deleted_at datetime)`,
	}
	for _, stmt := range stmts {
		mustExec(t, db, stmt)
	}
	return db
}

func mustExec(t *testing.T, db *gorm.DB, query string, args ...any) {
	t.Helper()
	if err := db.Exec(query, args...).Error; err != nil {
		t.Fatalf("exec %q: %v", query, err)
	}
}

func assertInlineBody(t *testing.T, got Result, kind, body string) {
	t.Helper()
	block := inlineByKind(got, kind)
	if block == nil {
		t.Fatalf("missing inline block kind %q in %#v", kind, got.InlineBlocks)
	}
	if block.Body != body {
		t.Fatalf("inline body for %s = %q, want %q", kind, block.Body, body)
	}
}

func inlineByKind(got Result, kind string) *InlineBlock {
	for i := range got.InlineBlocks {
		if got.InlineBlocks[i].Kind == kind {
			return &got.InlineBlocks[i]
		}
	}
	return nil
}

func assertDropReason(t *testing.T, got Result, kind, id, reason string) {
	t.Helper()
	for _, drop := range got.DroppedReferences {
		if drop.Kind != kind {
			continue
		}
		if id != "" && drop.ID != id {
			continue
		}
		if drop.Reason != reason {
			t.Fatalf("drop reason for %s/%s = %q, want %q", kind, id, drop.Reason, reason)
		}
		return
	}
	t.Fatalf("missing dropped reference %s/%s in %#v", kind, id, got.DroppedReferences)
}

func contains(values []string, target string) bool {
	for _, value := range values {
		if value == target {
			return true
		}
	}
	return false
}
