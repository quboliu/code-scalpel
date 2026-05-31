package documenttemplate

import (
	"encoding/json"
	"errors"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	paradigmpkg "github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

func TestCreateVersionSetDefaultAndArchive(t *testing.T) {
	db := newTemplateTestDB(t)
	userID := uuid.New()
	svc := NewService(db)

	template, versions, err := svc.Create(userID, CreateTemplateRequest{
		Name:         "PRD",
		Slug:         "prd",
		BodyMarkdown: "# {{ title }}",
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if template.OwnerID == nil || *template.OwnerID != userID || len(versions) != 1 {
		t.Fatalf("unexpected template: %+v versions=%+v", template, versions)
	}
	template, versions, err = svc.CreateVersion(userID, template.ID, CreateVersionRequest{
		BodyMarkdown: "# v2",
		SetDefault:   true,
	})
	if err != nil {
		t.Fatalf("CreateVersion: %v", err)
	}
	if len(versions) != 2 || template.DefaultVersionID == nil || *template.DefaultVersionID != versions[0].ID {
		t.Fatalf("default version not updated: template=%+v versions=%+v", template, versions)
	}
	if err := svc.Archive(userID, template.ID); err != nil {
		t.Fatalf("Archive: %v", err)
	}
	_, _, err = svc.Get(userID, template.ID)
	if !errors.Is(err, ErrNotFound) {
		t.Fatalf("Get archived err = %v, want ErrNotFound", err)
	}
}

func TestSystemTemplateIsReadOnly(t *testing.T) {
	db := newTemplateTestDB(t)
	userID := uuid.New()
	template := models.DocumentTemplate{
		ID:         uuid.New(),
		Slug:       "system-prd",
		Name:       "System PRD",
		Tags:       "[]",
		Visibility: models.DocumentTemplateVisibilitySystem,
		Status:     models.DocumentTemplateStatusActive,
	}
	if err := db.Create(&template).Error; err != nil {
		t.Fatalf("create system template: %v", err)
	}
	_, _, err := NewService(db).Update(userID, template.ID, UpdateTemplateRequest{Name: stringPtr("new")})
	if !errors.Is(err, ErrSystemReadOnly) {
		t.Fatalf("Update system err = %v, want ErrSystemReadOnly", err)
	}
}

func TestCreateWithParadigmReturnsNormalizedParadigm(t *testing.T) {
	db := newTemplateTestDB(t)
	userID := uuid.New()
	svc := NewService(db)

	template, _, err := svc.Create(userID, CreateTemplateRequest{
		Name: "Decision Brief",
		Paradigm: json.RawMessage(`{
			"guidance":"Lead with the decision.",
			"outline":{"enabled":true,"sections":[{"level":1,"title":"Decision"}]}
		}`),
	})
	if err != nil {
		t.Fatalf("Create with paradigm: %v", err)
	}

	gotTemplate, versions, err := svc.Get(userID, template.ID)
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	response, err := toTemplateResponse(gotTemplate, versions)
	if err != nil {
		t.Fatalf("toTemplateResponse: %v", err)
	}
	if len(response.Versions) != 1 {
		t.Fatalf("versions len = %d, want 1", len(response.Versions))
	}
	version := response.Versions[0]
	if got, want := version.SchemaVersion, paradigmpkg.SchemaVersionParadigmDoc; got != want {
		t.Fatalf("schema_version = %d, want %d", got, want)
	}
	doc := decodeParadigmResponse(t, version.Paradigm)
	if got, want := doc.Guidance, "Lead with the decision."; got != want {
		t.Fatalf("guidance = %q, want %q", got, want)
	}
	if doc.Outline == nil || !doc.Outline.Enabled || len(doc.Outline.Sections) != 1 {
		t.Fatalf("outline = %+v, want one enabled section", doc.Outline)
	}
	if got, want := doc.Outline.Sections[0].Title, "Decision"; got != want {
		t.Fatalf("outline section title = %q, want %q", got, want)
	}
	if got, want := doc.AgentMeta.MetaVersion, 1; got != want {
		t.Fatalf("agent_meta.meta_version = %d, want %d", got, want)
	}
	if len(doc.AgentMeta.Priority) == 0 {
		t.Fatal("agent_meta.priority should be default-filled")
	}
	if doc.StructureParadigm.Progression == nil {
		t.Fatal("structure_paradigm.progression should be default-filled")
	}
}

func TestCreateLegacyBodyMarkdownReturnsV0Paradigm(t *testing.T) {
	db := newTemplateTestDB(t)
	userID := uuid.New()
	svc := NewService(db)
	body := "# Intro\n\nBody\n\n## Details"

	template, _, err := svc.Create(userID, CreateTemplateRequest{
		Name:         "Legacy Template",
		BodyMarkdown: body,
	})
	if err != nil {
		t.Fatalf("Create legacy: %v", err)
	}

	gotTemplate, versions, err := svc.Get(userID, template.ID)
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	response, err := toTemplateResponse(gotTemplate, versions)
	if err != nil {
		t.Fatalf("toTemplateResponse: %v", err)
	}
	if len(response.Versions) != 1 {
		t.Fatalf("versions len = %d, want 1", len(response.Versions))
	}
	version := response.Versions[0]
	if got, want := version.SchemaVersion, paradigmpkg.SchemaVersionLegacyMarkdown; got != want {
		t.Fatalf("schema_version = %d, want %d", got, want)
	}
	if got := version.BodyMarkdown; got != body {
		t.Fatalf("body_markdown = %q, want %q", got, body)
	}
	doc := decodeParadigmResponse(t, version.Paradigm)
	if doc.Outline == nil || !doc.Outline.Enabled {
		t.Fatalf("outline = %+v, want enabled outline", doc.Outline)
	}
	if got, want := len(doc.Outline.Sections), 2; got != want {
		t.Fatalf("outline sections len = %d, want %d", got, want)
	}
	if got, want := doc.Outline.Sections[0].Title, "Intro"; got != want {
		t.Fatalf("section[0].title = %q, want %q", got, want)
	}
	if got, want := doc.Outline.Sections[1].Title, "Details"; got != want {
		t.Fatalf("section[1].title = %q, want %q", got, want)
	}
}

func TestListBoundDocumentsReturnsCurrentUsersTemplateBindings(t *testing.T) {
	db := newTemplateTestDB(t)
	userID := uuid.New()
	otherUserID := uuid.New()
	svc := NewService(db)

	template, versions, err := svc.Create(userID, CreateTemplateRequest{
		Name:         "Binding Template",
		BodyMarkdown: "# V1",
	})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	version1ID := versions[0].ID

	template, versions, err = svc.CreateVersion(userID, template.ID, CreateVersionRequest{
		BodyMarkdown: "# V2",
		SetDefault:   true,
	})
	if err != nil {
		t.Fatalf("CreateVersion: %v", err)
	}
	version2ID := versions[0].ID

	otherTemplate, otherVersions, err := svc.Create(userID, CreateTemplateRequest{
		Name:         "Other Template",
		BodyMarkdown: "# Other",
	})
	if err != nil {
		t.Fatalf("Create other template: %v", err)
	}

	userCollectionID := insertTemplateTestCollection(t, db, userID)
	otherCollectionID := insertTemplateTestCollection(t, db, otherUserID)
	docOldID := uuid.New()
	docLatestID := uuid.New()
	otherUserDocID := uuid.New()
	otherTemplateDocID := uuid.New()
	insertTemplateTestDocument(t, db, docOldID, userCollectionID, userID, "A outdated", version1ID)
	insertTemplateTestDocument(t, db, docLatestID, userCollectionID, userID, "B latest", version2ID)
	insertTemplateTestDocument(t, db, otherUserDocID, otherCollectionID, otherUserID, "C hidden", version1ID)
	insertTemplateTestDocument(t, db, otherTemplateDocID, userCollectionID, userID, "D other template", otherVersions[0].ID)

	docs, total, err := svc.ListBoundDocuments(userID, template.ID)
	if err != nil {
		t.Fatalf("ListBoundDocuments: %v", err)
	}
	if total != 2 || len(docs) != 2 {
		t.Fatalf("bound docs total=%d len=%d docs=%+v, want 2", total, len(docs), docs)
	}

	byID := map[string]BoundDocumentResponse{}
	for _, doc := range docs {
		byID[doc.ID] = doc
	}
	oldDoc, ok := byID[docOldID.String()]
	if !ok {
		t.Fatalf("missing outdated doc in %+v", docs)
	}
	if oldDoc.BoundTemplateVersionID != version1ID.String() || oldDoc.VersionNo != 1 || !oldDoc.IsOutdated {
		t.Fatalf("old doc = %+v, want version 1 outdated", oldDoc)
	}
	latestDoc, ok := byID[docLatestID.String()]
	if !ok {
		t.Fatalf("missing latest doc in %+v", docs)
	}
	if latestDoc.BoundTemplateVersionID != version2ID.String() || latestDoc.VersionNo != 2 || latestDoc.IsOutdated {
		t.Fatalf("latest doc = %+v, want version 2 not outdated", latestDoc)
	}
	if _, ok := byID[otherUserDocID.String()]; ok {
		t.Fatalf("other user's doc leaked into result: %+v", docs)
	}
	if _, ok := byID[otherTemplateDocID.String()]; ok {
		t.Fatalf("other template doc leaked into result: %+v", docs)
	}
	if otherTemplate.ID == uuid.Nil {
		t.Fatal("other template should have been created")
	}
}

func newTemplateTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:"+uuid.NewString()+"?mode=memory&cache=shared"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	for _, stmt := range []string{
		`CREATE TABLE document_templates (
			id text primary key,
			slug text not null,
			name text not null,
			description text,
			category text,
			tags text not null,
			visibility text not null,
			owner_id text,
			scope_project_id text,
			default_version_id text,
			status text not null,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE document_template_versions (
			id text primary key,
			template_id text not null,
			version_no integer not null,
			body_markdown text not null,
			schema_version int not null default 0,
			paradigm_json jsonb not null default '{}',
			variables_schema text not null,
			diagram_slots text not null,
			sample_context text not null,
			status text not null,
			created_by text,
			created_at datetime,
			updated_at datetime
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
			title text not null,
			icon text,
			tags text,
			content text,
			markdown text,
			framework text,
			attachments text,
			bound_template_version_id text,
			current_revision_id text,
			forked_from_document_id text,
			forked_from_revision_id text,
			sort_order integer,
			word_count integer,
			is_archived boolean,
			is_pinned boolean,
			created_at datetime,
			updated_at datetime
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create schema: %v", err)
		}
	}
	return db
}

func insertTemplateTestCollection(t *testing.T, db *gorm.DB, ownerID uuid.UUID) uuid.UUID {
	t.Helper()

	id := uuid.New()
	if err := db.Exec(
		`INSERT INTO document_collections (id, owner_id, name, slug, visibility, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
		id.String(),
		ownerID.String(),
		"test collection",
		"collection-"+id.String(),
		"private",
		0,
	).Error; err != nil {
		t.Fatalf("insert collection: %v", err)
	}
	return id
}

func insertTemplateTestDocument(t *testing.T, db *gorm.DB, id, collectionID, userID uuid.UUID, title string, boundVersionID uuid.UUID) {
	t.Helper()

	if err := db.Exec(
		`INSERT INTO documents (id, collection_id, created_by, title, tags, content, markdown, attachments, bound_template_version_id, sort_order, word_count, is_archived, is_pinned) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(),
		collectionID.String(),
		userID.String(),
		title,
		"[]",
		"{}",
		"",
		"{}",
		boundVersionID.String(),
		0,
		0,
		false,
		false,
	).Error; err != nil {
		t.Fatalf("insert document: %v", err)
	}
}

func decodeParadigmResponse(t *testing.T, raw json.RawMessage) paradigmpkg.ParadigmDoc {
	t.Helper()
	var doc paradigmpkg.ParadigmDoc
	if err := json.Unmarshal(raw, &doc); err != nil {
		t.Fatalf("decode paradigm response: %v", err)
	}
	return doc
}

func stringPtr(value string) *string {
	return &value
}
