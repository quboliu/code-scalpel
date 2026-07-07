package doccreation

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	paradigmpkg "github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

func TestManualParadigmLifecycleAndBoundDocuments(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	otherUserID := uuid.New()
	svc := NewService(NewGormRepository(db))

	created, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:        "Decision Brief",
		Slug:        "decision-brief",
		Description: "Manual writing paradigm",
		Paradigm:    json.RawMessage(`{"guidance":"Lead with the decision.","agent_meta":{"summary":"Decision brief pattern"}}`),
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	if created.Template.Visibility != models.DocumentTemplateVisibilityPrivate {
		t.Fatalf("visibility = %q, want private", created.Template.Visibility)
	}
	if len(created.Versions) != 1 {
		t.Fatalf("versions len = %d, want 1", len(created.Versions))
	}
	v1 := created.Versions[0]
	if v1.SchemaVersion != paradigmpkg.SchemaVersionParadigmDoc {
		t.Fatalf("schema_version = %d, want 1", v1.SchemaVersion)
	}
	if created.Template.DefaultVersionID == nil || *created.Template.DefaultVersionID != v1.ID {
		t.Fatalf("default_version_id = %v, want %s", created.Template.DefaultVersionID, v1.ID)
	}

	var storedV1 models.DocumentTemplateVersion
	if err := db.First(&storedV1, "id = ?", v1.ID).Error; err != nil {
		t.Fatalf("fetch stored v1: %v", err)
	}
	if storedV1.SchemaVersion != paradigmpkg.SchemaVersionParadigmDoc {
		t.Fatalf("stored schema_version = %d, want 1", storedV1.SchemaVersion)
	}
	if strings.TrimSpace(storedV1.BodyMarkdown) != "" {
		t.Fatalf("body_markdown = %q, want empty for paradigm doc", storedV1.BodyMarkdown)
	}
	if !strings.Contains(storedV1.ParadigmJSON, "structure_paradigm") {
		t.Fatalf("paradigm_json was not normalized: %s", storedV1.ParadigmJSON)
	}

	templateID := uuid.MustParse(created.Template.ID)
	detail, err := svc.GetParadigm(userID, templateID)
	if err != nil {
		t.Fatalf("GetParadigm: %v", err)
	}
	if got, want := detail.Versions[0].Paradigm.Guidance, "Lead with the decision."; got != want {
		t.Fatalf("detail guidance = %q, want %q", got, want)
	}
	if got, want := detail.Versions[0].Paradigm.AgentMeta.Summary, "Decision brief pattern"; got != want {
		t.Fatalf("detail agent summary = %q, want %q", got, want)
	}

	withV2, err := svc.CreateParadigmVersion(userID, templateID, CreateParadigmVersionRequest{
		Paradigm: json.RawMessage(`{"guidance":"Lead with the consequence.","agent_meta":{"summary":"Consequence-first pattern"}}`),
	})
	if err != nil {
		t.Fatalf("CreateParadigmVersion: %v", err)
	}
	if len(withV2.Versions) != 2 {
		t.Fatalf("versions len = %d, want 2", len(withV2.Versions))
	}
	if withV2.Template.DefaultVersionID == nil || *withV2.Template.DefaultVersionID != v1.ID {
		t.Fatalf("default changed unexpectedly: %v, want %s", withV2.Template.DefaultVersionID, v1.ID)
	}
	v2 := withV2.Versions[0]
	if v2.VersionNo != 2 || v2.SchemaVersion != paradigmpkg.SchemaVersionParadigmDoc {
		t.Fatalf("v2 version/schema = %d/%d, want 2/1", v2.VersionNo, v2.SchemaVersion)
	}

	defaulted, err := svc.SetParadigmDefaultVersion(userID, templateID, uuid.MustParse(v2.ID))
	if err != nil {
		t.Fatalf("SetParadigmDefaultVersion: %v", err)
	}
	if defaulted.Template.DefaultVersionID == nil || *defaulted.Template.DefaultVersionID != v2.ID {
		t.Fatalf("default_version_id = %v, want %s", defaulted.Template.DefaultVersionID, v2.ID)
	}

	otherTemplate, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:     "Other Paradigm",
		Paradigm: json.RawMessage(`{"guidance":"Other.","agent_meta":{"summary":"Other pattern"}}`),
	})
	if err != nil {
		t.Fatalf("CreateParadigm other: %v", err)
	}
	collectionID := insertParadigmTestCollection(t, db, userID)
	otherCollectionID := insertParadigmTestCollection(t, db, otherUserID)
	docOldID := uuid.New()
	docLatestID := uuid.New()
	otherUserDocID := uuid.New()
	otherTemplateDocID := uuid.New()
	insertParadigmTestDocument(t, db, docOldID, collectionID, userID, "A outdated", uuid.MustParse(v1.ID))
	insertParadigmTestDocument(t, db, docLatestID, collectionID, userID, "B latest", uuid.MustParse(v2.ID))
	insertParadigmTestDocument(t, db, otherUserDocID, otherCollectionID, otherUserID, "C hidden", uuid.MustParse(v1.ID))
	insertParadigmTestDocument(t, db, otherTemplateDocID, collectionID, userID, "D other paradigm", uuid.MustParse(otherTemplate.Versions[0].ID))

	list, total, err := svc.ListParadigms(userID)
	if err != nil {
		t.Fatalf("ListParadigms: %v", err)
	}
	if total != 2 {
		t.Fatalf("list total = %d, want 2", total)
	}
	item := findParadigmListItem(t, list, created.Template.ID)
	if item.VersionsCount != 2 || item.BoundDocumentsCount != 2 {
		t.Fatalf("list counts = versions:%d bound:%d, want 2/2", item.VersionsCount, item.BoundDocumentsCount)
	}
	if item.DefaultVersion == nil || item.DefaultVersion.Paradigm.AgentMeta.Summary != "Consequence-first pattern" {
		t.Fatalf("default version summary = %+v, want v2 summary", item.DefaultVersion)
	}

	docs, docsTotal, err := svc.ListBoundParadigmDocuments(userID, templateID)
	if err != nil {
		t.Fatalf("ListBoundParadigmDocuments: %v", err)
	}
	if docsTotal != 2 || len(docs) != 2 {
		t.Fatalf("bound docs total=%d len=%d docs=%+v, want 2", docsTotal, len(docs), docs)
	}
	byID := map[string]BoundParadigmDocumentResponse{}
	for _, doc := range docs {
		byID[doc.ID] = doc
	}
	oldDoc := byID[docOldID.String()]
	if oldDoc.BoundTemplateVersionID != v1.ID || oldDoc.VersionNo != 1 || !oldDoc.IsOutdated {
		t.Fatalf("old doc = %+v, want v1 outdated", oldDoc)
	}
	latestDoc := byID[docLatestID.String()]
	if latestDoc.BoundTemplateVersionID != v2.ID || latestDoc.VersionNo != 2 || latestDoc.IsOutdated {
		t.Fatalf("latest doc = %+v, want v2 current", latestDoc)
	}
	if _, ok := byID[otherUserDocID.String()]; ok {
		t.Fatalf("other user's doc leaked into result: %+v", docs)
	}
	if _, ok := byID[otherTemplateDocID.String()]; ok {
		t.Fatalf("other template doc leaked into result: %+v", docs)
	}
}

func TestPublishThenDraftEditDoesNotChangePublicWritingParadigm(t *testing.T) {
	db := newDocCreationTestDB(t)
	ownerID := uuid.New()
	consumerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	created, err := svc.CreateParadigm(ownerID, CreateParadigmRequest{
		Name:         "Decision Brief Stable",
		BodyMarkdown: "published body",
		Paradigm:     json.RawMessage(`{"guidance":"Published guidance.","agent_meta":{"summary":"Published"}}`),
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	templateID := uuid.MustParse(created.Template.ID)
	published, err := svc.PublishParadigm(ownerID, templateID)
	if err != nil {
		t.Fatalf("PublishParadigm: %v", err)
	}
	if published.Template.PublishedVersionID == nil {
		t.Fatal("published_version_id is nil after publish")
	}
	publishedVersionID := *published.Template.PublishedVersionID

	if _, err := svc.CreateParadigmVersion(ownerID, templateID, CreateParadigmVersionRequest{
		BodyMarkdown: "draft body",
		Paradigm:     json.RawMessage(`{"guidance":"Draft guidance.","agent_meta":{"summary":"Draft"}}`),
		SetDefault:   true,
	}); err != nil {
		t.Fatalf("CreateParadigmVersion draft: %v", err)
	}

	ownerDetail, err := svc.GetParadigm(ownerID, templateID)
	if err != nil {
		t.Fatalf("owner GetParadigm: %v", err)
	}
	if len(ownerDetail.Versions) != 2 || ownerDetail.Template.DefaultVersionID == nil || *ownerDetail.Template.DefaultVersionID == publishedVersionID {
		t.Fatalf("owner detail did not expose editable draft state: %+v", ownerDetail)
	}

	publicDetail, err := svc.GetParadigm(consumerID, templateID)
	if err != nil {
		t.Fatalf("consumer GetParadigm: %v", err)
	}
	if len(publicDetail.Versions) != 1 || publicDetail.Versions[0].ID != publishedVersionID {
		t.Fatalf("consumer versions = %+v, want only published %s", publicDetail.Versions, publishedVersionID)
	}
	if publicDetail.Versions[0].Paradigm.AgentMeta.Summary != "Published" {
		t.Fatalf("consumer summary = %q, want Published", publicDetail.Versions[0].Paradigm.AgentMeta.Summary)
	}

	templates, _, err := svc.ListTemplates(consumerID, "")
	if err != nil {
		t.Fatalf("ListTemplates consumer: %v", err)
	}
	if len(templates) != 1 || templates[0].ID.String() != publishedVersionID {
		t.Fatalf("consumer templates = %+v, want only published %s", templates, publishedVersionID)
	}
}

func TestPublishWritingParadigmWithoutVersionFails(t *testing.T) {
	db := newDocCreationTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))
	tmpl := models.DocumentTemplate{
		ID:         uuid.New(),
		Slug:       "empty-" + uuid.NewString()[:6],
		Name:       "Empty",
		Tags:       "[]",
		Visibility: models.DocumentTemplateVisibilityPrivate,
		OwnerID:    userID,
		Status:     models.DocumentTemplateStatusActive,
	}
	if err := db.Create(&tmpl).Error; err != nil {
		t.Fatalf("seed empty template: %v", err)
	}

	_, err := svc.PublishParadigm(userID, tmpl.ID)
	if !errors.Is(err, ErrDocumentTemplatePublishMissing) {
		t.Fatalf("PublishParadigm err = %v, want ErrDocumentTemplatePublishMissing", err)
	}
}

func findParadigmListItem(t *testing.T, items []ParadigmListItemResponse, id string) ParadigmListItemResponse {
	t.Helper()
	for _, item := range items {
		if item.ID == id {
			return item
		}
	}
	t.Fatalf("missing paradigm %s in %+v", id, items)
	return ParadigmListItemResponse{}
}

func insertParadigmTestCollection(t *testing.T, db *gorm.DB, ownerID uuid.UUID) uuid.UUID {
	t.Helper()
	id := uuid.New()
	if err := db.Exec(
		`INSERT INTO document_collections (id, owner_id, name, slug, sort_order) VALUES (?, ?, ?, ?, ?)`,
		id.String(),
		ownerID.String(),
		"test collection",
		"collection-"+id.String(),
		0,
	).Error; err != nil {
		t.Fatalf("insert collection: %v", err)
	}
	return id
}

func insertParadigmTestDocument(t *testing.T, db *gorm.DB, id, collectionID, userID uuid.UUID, title string, boundVersionID uuid.UUID) {
	t.Helper()
	if err := db.Exec(
		`INSERT INTO documents (id, collection_id, owner_id, visibility, created_by, title, tags, content, markdown, attachments, bound_template_version_id, sort_order, word_count, is_archived, is_pinned) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id.String(),
		collectionID.String(),
		userID.String(),
		models.DocumentVisibilityPrivate,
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
