package diagramset

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"reflect"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type fakeThumbnailStore struct {
	deleteErr   error
	deletedKeys []string
}

func (f *fakeThumbnailStore) Stat(context.Context, string) (ThumbnailObjectInfo, error) {
	return ThumbnailObjectInfo{}, errors.New("not implemented")
}

func (f *fakeThumbnailStore) Download(context.Context, string) (io.ReadCloser, error) {
	return nil, errors.New("not implemented")
}

func (f *fakeThumbnailStore) Delete(_ context.Context, key string) error {
	f.deletedKeys = append(f.deletedKeys, key)
	return f.deleteErr
}

func TestCreateSetsOwnerID(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "用户流程图",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, userID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if diagram.SourceKind != models.DiagramSourceUser {
		t.Fatalf("source_kind = %s, want user", diagram.SourceKind)
	}
	if diagram.OwnerID != userID {
		t.Fatalf("owner_id = %v, want %s", diagram.OwnerID, userID)
	}
	if diagram.Visibility != models.VisibilityPrivate {
		t.Fatalf("visibility = %s, want private", diagram.Visibility)
	}
	if diagram.Status != "draft" {
		t.Fatalf("status = %q, want draft", diagram.Status)
	}
}

func TestCreateAIGeneratedSetsSourceKindAndOwnerID(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	diagram, err := svc.CreateAIGenerated(CreateDiagramSetRequest{
		Name:   "AI 流程图",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, userID)
	if err != nil {
		t.Fatalf("CreateAIGenerated: %v", err)
	}
	if diagram.SourceKind != models.DiagramSourceAIGenerated {
		t.Fatalf("source_kind = %s, want ai_generated", diagram.SourceKind)
	}
	if diagram.OwnerID != userID {
		t.Fatalf("owner_id = %v, want %s", diagram.OwnerID, userID)
	}
}

func TestListDoesNotTreatUserOwnedBuiltinMarkerAsSnapshotBypass(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	viewerID := uuid.New()
	versionID := uuid.New()
	row := createDiagramSetForTest(t, db, models.DiagramSet{
		ID:                 uuid.New(),
		Name:               "forged builtin",
		Engine:             "mermaid",
		Source:             "draft-secret",
		SourceKind:         models.DiagramSourceBuiltin,
		OwnerID:            ownerID,
		Visibility:         models.VisibilityPublic,
		PublishedVersionID: &versionID,
		ThumbnailStatus:    models.ThumbnailPending,
	})
	if err := db.Create(&models.DiagramSetVersion{ID: versionID, DiagramSetID: row.ID, VersionNo: 1, TemplateBody: "published-v1"}).Error; err != nil {
		t.Fatalf("create published version: %v", err)
	}

	rows, _, err := NewService(NewGormRepository(db)).List(viewerID, ListFilter{Page: 1, PageSize: 10})
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	for _, got := range rows {
		if got.ID == row.ID && got.Source != "published-v1" {
			t.Fatalf("forged builtin source = %q, want frozen published source", got.Source)
		}
	}
}

func TestListOmitsPublicNonOwnerDiagramWithoutValidPublishedSnapshot(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	viewerID := uuid.New()
	noSnapshotID := uuid.New()
	foreignPointerID := uuid.New()
	otherDiagramID := uuid.New()
	foreignVersionID := uuid.New()
	for _, row := range []models.DiagramSet{
		{ID: noSnapshotID, Name: "no snapshot", Engine: "mermaid", Source: "draft-secret", SourceKind: models.DiagramSourceUser, OwnerID: ownerID, Visibility: models.VisibilityPublic, ThumbnailStatus: models.ThumbnailPending},
		{ID: foreignPointerID, Name: "foreign pointer", Engine: "mermaid", Source: "draft-secret", SourceKind: models.DiagramSourceUser, OwnerID: ownerID, Visibility: models.VisibilityPublic, PublishedVersionID: &foreignVersionID, ThumbnailStatus: models.ThumbnailPending},
		{ID: otherDiagramID, Name: "other", Engine: "mermaid", Source: "other draft", SourceKind: models.DiagramSourceUser, OwnerID: ownerID, Visibility: models.VisibilityPrivate, ThumbnailStatus: models.ThumbnailPending},
	} {
		createDiagramSetForTest(t, db, row)
	}
	if err := db.Create(&models.DiagramSetVersion{ID: foreignVersionID, DiagramSetID: otherDiagramID, VersionNo: 1, TemplateBody: "other-private-version"}).Error; err != nil {
		t.Fatalf("create foreign version: %v", err)
	}

	rows, _, err := NewService(NewGormRepository(db)).List(viewerID, ListFilter{Page: 1, PageSize: 10})
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if containsDiagramID(rows, noSnapshotID) || containsDiagramID(rows, foreignPointerID) {
		t.Fatalf("public rows without valid own snapshot leaked: %#v", rows)
	}
	if _, err := NewService(NewGormRepository(db)).Get(viewerID, noSnapshotID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("Get public diagram without snapshot err = %v, want ErrNotFound", err)
	}
}

func TestDiagramIRPersistsThroughCreateUpdateAndVersion(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	initialIR := json.RawMessage(`{"type":"flowchart","nodes":[{"id":"a","label":"A","shape":"process"}],"edges":[]}`)
	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Drawio IR",
		Engine: "drawio",
		Source: "<mxfile></mxfile>",
		IR:     initialIR,
	}, userID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if diagram.IR == nil || !strings.Contains(*diagram.IR, `"nodes"`) {
		t.Fatalf("created IR = %v, want JSON", diagram.IR)
	}

	nextIR := json.RawMessage(`{"type":"flowchart","nodes":[{"id":"a","label":"A","shape":"process"},{"id":"b","label":"B","shape":"db"}],"edges":[{"from":"a","to":"b"}]}`)
	updated, err := svc.Update(userID, diagram.ID, UpdateDiagramSetRequest{IR: &nextIR})
	if err != nil {
		t.Fatalf("Update IR: %v", err)
	}
	if updated.IR == nil || !strings.Contains(*updated.IR, `"db"`) {
		t.Fatalf("updated IR = %v, want next JSON", updated.IR)
	}

	versionIR := json.RawMessage(`{"type":"flowchart","nodes":[{"id":"v","label":"V","shape":"process"}],"edges":[]}`)
	v, err := svc.CreateVersion(userID, diagram.ID, CreateDiagramSetVersionRequest{
		Title:        "v2",
		TemplateBody: "<mxfile><diagram/></mxfile>",
		IR:           versionIR,
	})
	if err != nil {
		t.Fatalf("CreateVersion: %v", err)
	}
	if v.IR == nil || !strings.Contains(*v.IR, `"v"`) {
		t.Fatalf("version IR = %v, want version JSON", v.IR)
	}
	latest, err := svc.Get(userID, diagram.ID)
	if err != nil {
		t.Fatalf("Get latest: %v", err)
	}
	if latest.IR == nil || *latest.IR != *v.IR {
		t.Fatalf("latest IR = %v, want version IR %v", latest.IR, v.IR)
	}
}

func TestAccessPolicyPreventsCrossUserIDOR(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	otherID := uuid.New()
	svc := NewService(NewGormRepository(db))

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Owner only",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	if _, err := svc.Get(otherID, diagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("cross-user Get err = %v, want ErrNotFound", err)
	}

	nextName := "Hacked"
	if _, err := svc.Update(otherID, diagram.ID, UpdateDiagramSetRequest{Name: &nextName}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("cross-user Update err = %v, want ErrNotFound", err)
	}

	if err := svc.Delete(otherID, diagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("cross-user Delete err = %v, want ErrNotFound", err)
	}

	got, err := svc.Get(ownerID, diagram.ID)
	if err != nil {
		t.Fatalf("owner Get after denied operations: %v", err)
	}
	if got.Name != "Owner only" {
		t.Fatalf("name after denied update = %q, want original", got.Name)
	}
}

func TestAccessPolicyAllowsBuiltinReadForAnyUser(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	userA := uuid.New()
	userB := uuid.New()
	svc := NewService(NewGormRepository(db))
	builtin := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Builtin template",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceBuiltin,
		Status:          "active",
	})

	if _, err := svc.Get(userA, builtin.ID); err != nil {
		t.Fatalf("userA Get builtin: %v", err)
	}
	if _, err := svc.Get(userB, builtin.ID); err != nil {
		t.Fatalf("userB Get builtin: %v", err)
	}
}

func TestThumbnailRefScopesReadyThumbnails(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	otherID := uuid.New()
	svc := NewService(NewGormRepository(db))

	builtin := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Builtin thumbnail",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		Thumbnail:       "diagram-thumbnails/builtin.svg",
		ThumbnailStatus: models.ThumbnailReady,
		SourceKind:      models.DiagramSourceBuiltin,
		Status:          "active",
	})
	userDiagram := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Owner thumbnail",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		Thumbnail:       "diagram-thumbnails/owner.svg",
		ThumbnailStatus: models.ThumbnailReady,
		SourceKind:      models.DiagramSourceUser,
		OwnerID:         ownerID,
		Status:          "draft",
	})
	aiDiagram := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "AI thumbnail",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		Thumbnail:       "diagram-thumbnails/ai.svg",
		ThumbnailStatus: models.ThumbnailReady,
		SourceKind:      models.DiagramSourceAIGenerated,
		OwnerID:         ownerID,
		Status:          "draft",
	})

	key, err := svc.ThumbnailRef(uuid.Nil, builtin.ID)
	if err != nil {
		t.Fatalf("anonymous builtin ThumbnailRef: %v", err)
	}
	if key != "diagram-thumbnails/builtin.svg" {
		t.Fatalf("anonymous builtin key = %q, want builtin key", key)
	}

	if _, err := svc.ThumbnailRef(uuid.Nil, userDiagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("anonymous owner ThumbnailRef err = %v, want ErrNotFound", err)
	}

	for _, tc := range []struct {
		name string
		id   uuid.UUID
		want string
	}{
		{name: "user", id: userDiagram.ID, want: "diagram-thumbnails/owner.svg"},
		{name: "ai_generated", id: aiDiagram.ID, want: "diagram-thumbnails/ai.svg"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			key, err := svc.ThumbnailRef(ownerID, tc.id)
			if err != nil {
				t.Fatalf("owner ThumbnailRef: %v", err)
			}
			if key != tc.want {
				t.Fatalf("owner key = %q, want %q", key, tc.want)
			}
			if _, err := svc.ThumbnailRef(otherID, tc.id); !errors.Is(err, ErrNotFound) {
				t.Fatalf("cross-user ThumbnailRef err = %v, want ErrNotFound", err)
			}
		})
	}
}

func TestAccessPolicyKeepsBuiltinReadOnlyForWrites(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))
	builtin := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Builtin template",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceBuiltin,
		Status:          "active",
	})

	nextName := "Should not update"
	if _, err := svc.Update(userID, builtin.ID, UpdateDiagramSetRequest{Name: &nextName}); !errors.Is(err, ErrBuiltinReadOnly) {
		t.Fatalf("builtin Update err = %v, want ErrBuiltinReadOnly", err)
	}
	if err := svc.Delete(userID, builtin.ID); !errors.Is(err, ErrBuiltinReadOnly) {
		t.Fatalf("builtin Delete err = %v, want ErrBuiltinReadOnly", err)
	}
	if _, err := svc.EnqueueReindex(userID, builtin.ID); !errors.Is(err, ErrBuiltinReadOnly) {
		t.Fatalf("builtin EnqueueReindex err = %v, want ErrBuiltinReadOnly", err)
	}
	if _, err := svc.CreateVersion(userID, builtin.ID, CreateDiagramSetVersionRequest{
		Title:        "v1",
		TemplateBody: "flowchart TD\nA-->B",
	}); !errors.Is(err, ErrBuiltinReadOnly) {
		t.Fatalf("builtin CreateVersion err = %v, want ErrBuiltinReadOnly", err)
	}
}

func TestAccessPolicyAllowsOwnerReadUpdateDelete(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Owner editable",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	if _, err := svc.Get(ownerID, diagram.ID); err != nil {
		t.Fatalf("owner Get: %v", err)
	}

	nextName := "Owner updated"
	updated, err := svc.Update(ownerID, diagram.ID, UpdateDiagramSetRequest{Name: &nextName})
	if err != nil {
		t.Fatalf("owner Update: %v", err)
	}
	if updated.Name != nextName {
		t.Fatalf("updated name = %q, want %q", updated.Name, nextName)
	}

	if err := svc.Delete(ownerID, diagram.ID); err != nil {
		t.Fatalf("owner Delete: %v", err)
	}
	if _, err := svc.Get(ownerID, diagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("owner Get after Delete err = %v, want ErrNotFound", err)
	}
}

func TestDeleteCascadesThumbnailObjectBestEffort(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	store := &fakeThumbnailStore{}
	svc := NewService(NewGormRepository(db)).WithThumbnailStore(store)
	diagram := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Owner thumbnail delete",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		Thumbnail:       "diagram-thumbnails/delete-me.svg",
		ThumbnailStatus: models.ThumbnailReady,
		SourceKind:      models.DiagramSourceUser,
		OwnerID:         ownerID,
		Status:          "draft",
	})

	if err := svc.Delete(ownerID, diagram.ID); err != nil {
		t.Fatalf("Delete returned error: %v", err)
	}
	if len(store.deletedKeys) != 1 || store.deletedKeys[0] != "diagram-thumbnails/delete-me.svg" {
		t.Fatalf("deleted keys = %#v, want thumbnail key", store.deletedKeys)
	}
	if _, err := svc.Get(ownerID, diagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("owner Get after Delete err = %v, want ErrNotFound", err)
	}
}

func TestDeleteIgnoresThumbnailObjectDeleteError(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	store := &fakeThumbnailStore{deleteErr: errors.New("object store unavailable")}
	svc := NewService(NewGormRepository(db)).WithThumbnailStore(store)
	diagram := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Owner thumbnail delete failure",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		Thumbnail:       "diagram-thumbnails/delete-fails.svg",
		ThumbnailStatus: models.ThumbnailReady,
		SourceKind:      models.DiagramSourceUser,
		OwnerID:         ownerID,
		Status:          "draft",
	})

	if err := svc.Delete(ownerID, diagram.ID); err != nil {
		t.Fatalf("Delete returned error: %v", err)
	}
	if len(store.deletedKeys) != 1 || store.deletedKeys[0] != "diagram-thumbnails/delete-fails.svg" {
		t.Fatalf("deleted keys = %#v, want thumbnail key despite store error", store.deletedKeys)
	}
	if _, err := svc.Get(ownerID, diagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("owner Get after Delete err = %v, want ErrNotFound", err)
	}
}

func TestOwnerCanPatchEngine(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Engine editable",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	nextEngine := "d2"
	updated, err := svc.Update(ownerID, diagram.ID, UpdateDiagramSetRequest{Engine: &nextEngine})
	if err != nil {
		t.Fatalf("Update engine: %v", err)
	}
	if updated.Engine != nextEngine {
		t.Fatalf("engine = %q, want %q", updated.Engine, nextEngine)
	}
	if updated.Source != diagram.Source {
		t.Fatalf("source = %q, want unchanged %q", updated.Source, diagram.Source)
	}
}

func TestPublishServesPublishedSnapshotToNonOwner(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	otherID := uuid.New()
	svc := NewService(NewGormRepository(db))

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Published flow",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	published, err := svc.Publish(ownerID, diagram.ID, diagram.LatestVersionNo)
	if err != nil {
		t.Fatalf("Publish: %v", err)
	}
	if published.Visibility != models.VisibilityPublic {
		t.Fatalf("visibility = %s, want public after publish", published.Visibility)
	}
	if published.PublishedVersionID == nil {
		t.Fatalf("published_version_id is nil, want version pointer")
	}
	if ToDiagramResponse(published).HasUnpublishedChanges {
		t.Fatalf("published diagram should not have unpublished changes")
	}

	nonOwner, err := svc.Get(otherID, diagram.ID)
	if err != nil {
		t.Fatalf("non-owner Get published diagram: %v", err)
	}
	if nonOwner.Source != "flowchart TD\nA-->B" {
		t.Fatalf("non-owner source = %q, want published v1", nonOwner.Source)
	}

	v2Source := "flowchart TD\nA-->B\nB-->C"
	v2, err := svc.CreateVersion(ownerID, diagram.ID, CreateDiagramSetVersionRequest{
		Title:        "v2",
		TemplateBody: v2Source,
	})
	if err != nil {
		t.Fatalf("CreateVersion v2: %v", err)
	}

	ownerView, err := svc.Get(ownerID, diagram.ID)
	if err != nil {
		t.Fatalf("owner Get after v2: %v", err)
	}
	if ownerView.Source != v2Source {
		t.Fatalf("owner source = %q, want latest draft v2", ownerView.Source)
	}

	nonOwnerAfterEdit, err := svc.Get(otherID, diagram.ID)
	if err != nil {
		t.Fatalf("non-owner Get after owner edit: %v", err)
	}
	if nonOwnerAfterEdit.Source != "flowchart TD\nA-->B" {
		t.Fatalf("non-owner source after owner edit = %q, want old published v1", nonOwnerAfterEdit.Source)
	}

	versions, err := svc.ListVersions(otherID, diagram.ID)
	if err != nil {
		t.Fatalf("non-owner ListVersions: %v", err)
	}
	if len(versions) != 1 || versions[0].TemplateBody != "flowchart TD\nA-->B" {
		t.Fatalf("non-owner versions = %+v, want only published v1", versions)
	}
	if _, err := svc.GetVersion(otherID, diagram.ID, v2.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("non-owner GetVersion unpublished v2 err = %v, want ErrNotFound", err)
	}
}

// TestDiagramHasUnpublishedChangesContentBased 锁住 flag 的内容比对修复：
// 经 Update（PATCH，改主表 source 但不 bump latest_version_no）编辑后，owner 的
// has_unpublished_changes 必须为 true——旧的「latest != published」判定在此场景下会
// 错误地返回 false（因 Update 不 bump 版本号）。非 owner 必须恒 false（不泄漏）。
func TestDiagramHasUnpublishedChangesContentBased(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	otherID := uuid.New()
	svc := NewService(NewGormRepository(db))

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Edit-after-publish",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if _, err := svc.Publish(ownerID, diagram.ID, diagram.LatestVersionNo); err != nil {
		t.Fatalf("Publish: %v", err)
	}

	// Update 改主表 source（不 bump latest_version_no），模拟编辑器自动存。
	edited := "flowchart TD\nA-->B\nB-->C"
	if _, err := svc.Update(ownerID, diagram.ID, UpdateDiagramSetRequest{Source: &edited}); err != nil {
		t.Fatalf("Update: %v", err)
	}

	ownerView, err := svc.Get(ownerID, diagram.ID)
	if err != nil {
		t.Fatalf("owner Get: %v", err)
	}
	if !ToDiagramResponse(ownerView).HasUnpublishedChanges {
		t.Fatalf("owner has_unpublished_changes = false after edit, want true (content-based)")
	}

	nonOwnerView, err := svc.Get(otherID, diagram.ID)
	if err != nil {
		t.Fatalf("non-owner Get: %v", err)
	}
	if ToDiagramResponse(nonOwnerView).HasUnpublishedChanges {
		t.Fatalf("non-owner has_unpublished_changes = true, want false (owner-only signal must not leak)")
	}
	if nonOwnerView.Source != "flowchart TD\nA-->B" {
		t.Fatalf("non-owner source = %q, want old published snapshot", nonOwnerView.Source)
	}
}

func TestUnpublishHidesDiagramFromNonOwner(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	otherID := uuid.New()
	svc := NewService(NewGormRepository(db))

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Temporary public flow",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if _, err := svc.Publish(ownerID, diagram.ID, diagram.LatestVersionNo); err != nil {
		t.Fatalf("Publish: %v", err)
	}

	rows, _, err := svc.List(otherID, ListFilter{Page: 1, PageSize: 30})
	if err != nil {
		t.Fatalf("non-owner List after publish: %v", err)
	}
	if !containsDiagramID(rows, diagram.ID) {
		t.Fatalf("published diagram missing from non-owner List")
	}

	unpublished, err := svc.Unpublish(ownerID, diagram.ID)
	if err != nil {
		t.Fatalf("Unpublish: %v", err)
	}
	if unpublished.Visibility != models.VisibilityPrivate {
		t.Fatalf("visibility = %s, want private after unpublish", unpublished.Visibility)
	}
	if unpublished.PublishedVersionID != nil {
		t.Fatalf("published_version_id = %v, want nil after unpublish", unpublished.PublishedVersionID)
	}

	if _, err := svc.Get(otherID, diagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("non-owner Get after unpublish err = %v, want ErrNotFound", err)
	}
	rows, _, err = svc.List(otherID, ListFilter{Page: 1, PageSize: 30})
	if err != nil {
		t.Fatalf("non-owner List after unpublish: %v", err)
	}
	if containsDiagramID(rows, diagram.ID) {
		t.Fatalf("unpublished diagram still present in non-owner List")
	}
}

// TestListPublicScopeExcludesOwnDrafts pins the read-only public library
// behavior backing /diagram-sets: scope=public returns published + builtin
// only, never the caller's own private draft — even though the default
// (visible) scope would include the caller's own draft.
func TestListPublicScopeExcludesOwnDrafts(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	// Caller's own private draft (unpublished).
	draft, err := svc.Create(CreateDiagramSetRequest{
		Name:   "My private draft",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create draft: %v", err)
	}

	// Caller's own published diagram.
	published, err := svc.Create(CreateDiagramSetRequest{
		Name:   "My published flow",
		Engine: "mermaid",
		Source: "flowchart TD\nX-->Y",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create published: %v", err)
	}
	if _, err := svc.Publish(ownerID, published.ID, published.LatestVersionNo); err != nil {
		t.Fatalf("Publish: %v", err)
	}

	// A builtin template.
	builtin := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Builtin template",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceBuiltin,
		Status:          "active",
	})

	// Default (visible) scope: the caller sees their own draft.
	visible, _, err := svc.List(ownerID, ListFilter{Page: 1, PageSize: 30})
	if err != nil {
		t.Fatalf("visible List: %v", err)
	}
	if !containsDiagramID(visible, draft.ID) {
		t.Fatalf("default scope should include the caller's own draft")
	}

	// Public scope: own draft excluded; published + builtin included.
	public, _, err := svc.List(ownerID, ListFilter{Scope: "public", Page: 1, PageSize: 30})
	if err != nil {
		t.Fatalf("public List: %v", err)
	}
	if containsDiagramID(public, draft.ID) {
		t.Fatalf("public scope must not include the caller's own private draft")
	}
	if !containsDiagramID(public, published.ID) {
		t.Fatalf("public scope must include published diagrams")
	}
	if !containsDiagramID(public, builtin.ID) {
		t.Fatalf("public scope must include builtin diagrams")
	}

	// "mine" scope (Phase B /diagram-sets my-asset module): the caller's own
	// non-builtin diagrams (draft + published), excluding builtin and others'.
	mine, _, err := svc.List(ownerID, ListFilter{Scope: "mine", Page: 1, PageSize: 30})
	if err != nil {
		t.Fatalf("mine List: %v", err)
	}
	if !containsDiagramID(mine, draft.ID) {
		t.Fatalf("mine scope must include the caller's own private draft")
	}
	if !containsDiagramID(mine, published.ID) {
		t.Fatalf("mine scope must include the caller's own published diagram")
	}
	if containsDiagramID(mine, builtin.ID) {
		t.Fatalf("mine scope must not include builtin diagrams")
	}
	// Another user's view of "mine" must not see the owner's diagrams.
	otherMine, _, err := svc.List(uuid.New(), ListFilter{Scope: "mine", Page: 1, PageSize: 30})
	if err != nil {
		t.Fatalf("other mine List: %v", err)
	}
	if containsDiagramID(otherMine, draft.ID) || containsDiagramID(otherMine, published.ID) {
		t.Fatalf("mine scope must be owner-isolated")
	}
}

func TestPublishRejectsStaleExpectedVersion(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Concurrent flow",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	published, err := svc.Publish(ownerID, diagram.ID, diagram.LatestVersionNo)
	if err != nil {
		t.Fatalf("initial Publish: %v", err)
	}
	staleExpected := published.LatestVersionNo

	if _, err := svc.CreateVersion(ownerID, diagram.ID, CreateDiagramSetVersionRequest{
		Title:        "v2",
		TemplateBody: "flowchart TD\nA-->B\nB-->C",
	}); err != nil {
		t.Fatalf("CreateVersion v2: %v", err)
	}
	if _, err := svc.Publish(ownerID, diagram.ID, staleExpected); !errors.Is(err, ErrVersionConflict) {
		t.Fatalf("Publish stale expected err = %v, want ErrVersionConflict", err)
	}
}

func TestPublishUnpublishRequireOwnerAndRejectBuiltin(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	otherID := uuid.New()
	svc := NewService(NewGormRepository(db))

	diagram, err := svc.Create(CreateDiagramSetRequest{
		Name:   "Owner publish only",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	if _, err := svc.Publish(otherID, diagram.ID, diagram.LatestVersionNo); !errors.Is(err, ErrNotFound) {
		t.Fatalf("cross-user Publish err = %v, want ErrNotFound", err)
	}
	if _, err := svc.Unpublish(otherID, diagram.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("cross-user Unpublish err = %v, want ErrNotFound", err)
	}

	builtin := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Builtin template",
		Engine:          "mermaid",
		Source:          "flowchart TD\nA-->B",
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceBuiltin,
		Status:          "active",
	})
	if _, err := svc.Publish(ownerID, builtin.ID, builtin.LatestVersionNo); !errors.Is(err, ErrBuiltinReadOnly) {
		t.Fatalf("builtin Publish err = %v, want ErrBuiltinReadOnly", err)
	}
	if _, err := svc.Unpublish(ownerID, builtin.ID); !errors.Is(err, ErrBuiltinReadOnly) {
		t.Fatalf("builtin Unpublish err = %v, want ErrBuiltinReadOnly", err)
	}
}

// TestForkPublishedDiagramCreatesPrivateCopy 验证 fork 一个已发布 diagram 成功：
// 新副本 owner=forkUser，forked_from=源 ID，source_kind=user，未发布（私有）。
func TestForkPublishedDiagramCreatesPrivateCopy(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	forkUserID := uuid.New()
	svc := NewService(NewGormRepository(db))

	// A 创建并发布一个 diagram
	src, err := svc.Create(CreateDiagramSetRequest{
		Name:   "公开流程图",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if _, err := svc.Publish(ownerID, src.ID, src.LatestVersionNo); err != nil {
		t.Fatalf("Publish: %v", err)
	}
	// 发布后作者继续编辑主表草稿；fork 必须复制 v1 而不是这个草稿。
	draft := "flowchart TD\nA-->B\nB-->secret"
	if _, err := svc.Update(ownerID, src.ID, UpdateDiagramSetRequest{Source: &draft}); err != nil {
		t.Fatalf("Update unpublished draft: %v", err)
	}

	// B fork A 的已发布 diagram
	forked, err := svc.Fork(forkUserID, src.ID)
	if err != nil {
		t.Fatalf("Fork: %v", err)
	}
	if forked.OwnerID != forkUserID {
		t.Fatalf("fork owner_id = %v, want %s", forked.OwnerID, forkUserID)
	}
	if forked.ForkedFromID == nil || *forked.ForkedFromID != src.ID {
		t.Fatalf("fork forked_from = %v, want %s", forked.ForkedFromID, src.ID)
	}
	if forked.SourceKind != models.DiagramSourceUser {
		t.Fatalf("fork source_kind = %s, want user", forked.SourceKind)
	}
	if forked.Visibility != models.VisibilityPrivate {
		t.Fatalf("fork visibility = %s, want private", forked.Visibility)
	}
	if forked.PublishedVersionID != nil {
		t.Fatalf("fork published_version_id = %v, want nil (private)", forked.PublishedVersionID)
	}
	if forked.ID == src.ID {
		t.Fatalf("fork id must differ from source id")
	}
	if forked.Source != "flowchart TD\nA-->B" {
		t.Fatalf("fork source = %q, want published snapshot", forked.Source)
	}
	_, err = svc.Fork(forkUserID, src.ID)
	if !errors.Is(err, ErrForkAlreadyExists) {
		t.Fatalf("second Fork err = %v, want ErrForkAlreadyExists", err)
	}
	if !strings.Contains(err.Error(), forked.ID.String()) {
		t.Fatalf("second Fork err = %v, want existing fork id %s", err, forked.ID)
	}
}

func TestForkRejectsPublicUserDiagramWithoutUsablePublishedSnapshot(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	forkUserID := uuid.New()
	svc := NewService(NewGormRepository(db))

	otherDiagramID := uuid.New()
	foreignVersionID := uuid.New()
	if err := db.Create(&models.DiagramSetVersion{
		ID:           foreignVersionID,
		DiagramSetID: otherDiagramID,
		VersionNo:    1,
		TemplateBody: "foreign-published-content",
	}).Error; err != nil {
		t.Fatalf("seed foreign version: %v", err)
	}

	for _, tc := range []struct {
		name    string
		pointer *uuid.UUID
	}{
		{name: "nil pointer", pointer: nil},
		{name: "foreign pointer", pointer: &foreignVersionID},
		{name: "missing pointer", pointer: ptrUUID(uuid.New())},
	} {
		t.Run(tc.name, func(t *testing.T) {
			src := createDiagramSetForTest(t, db, models.DiagramSet{
				Name:               "Broken public " + tc.name,
				Engine:             "mermaid",
				Source:             "author-draft-must-not-fork",
				ThumbnailStatus:    models.ThumbnailPending,
				SourceKind:         models.DiagramSourceUser,
				Visibility:         models.VisibilityPublic,
				Status:             "active",
				OwnerID:            ownerID,
				PublishedVersionID: tc.pointer,
			})

			if _, err := svc.Fork(forkUserID, src.ID); !errors.Is(err, ErrNotFound) {
				t.Fatalf("Fork(%s) err = %v, want ErrNotFound", tc.name, err)
			}
			var copies int64
			if err := db.Model(&models.DiagramSet{}).Where("forked_from_id = ?", src.ID).Count(&copies).Error; err != nil {
				t.Fatalf("count forks: %v", err)
			}
			if copies != 0 {
				t.Fatalf("Fork(%s) created %d copies, want 0", tc.name, copies)
			}
		})
	}
}

func ptrUUID(value uuid.UUID) *uuid.UUID { return &value }

// TestForkBuiltinDiagramCreatesPrivateCopy 验证 fork 一个 builtin diagram 成功。
func TestForkBuiltinDiagramCreatesPrivateCopy(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	forkUserID := uuid.New()
	svc := NewService(NewGormRepository(db))

	builtin := createDiagramSetForTest(t, db, models.DiagramSet{
		Name:            "Builtin template",
		Engine:          "mermaid",
		Source:          "flowchart TD\nX-->Y",
		ThumbnailStatus: models.ThumbnailPending,
		SourceKind:      models.DiagramSourceBuiltin,
		Status:          "active",
	})

	forked, err := svc.Fork(forkUserID, builtin.ID)
	if err != nil {
		t.Fatalf("Fork builtin: %v", err)
	}
	if forked.SourceKind != models.DiagramSourceUser {
		t.Fatalf("fork source_kind = %s, want user", forked.SourceKind)
	}
	if forked.ForkedFromID == nil || *forked.ForkedFromID != builtin.ID {
		t.Fatalf("fork forked_from = %v, want %s", forked.ForkedFromID, builtin.ID)
	}
	if forked.Visibility != models.VisibilityPrivate {
		t.Fatalf("fork visibility = %s, want private", forked.Visibility)
	}
	if forked.PublishedVersionID != nil {
		t.Fatalf("fork published_version_id = %v, want nil (private)", forked.PublishedVersionID)
	}
}

// TestForkPrivateDiagramReturnsNotFound 验证 fork 他人未发布的 diagram 返回 ErrNotFound。
func TestForkPrivateDiagramReturnsNotFound(t *testing.T) {
	db := newDiagramSetServiceTestDB(t)
	ownerID := uuid.New()
	forkUserID := uuid.New()
	svc := NewService(NewGormRepository(db))

	// 创建一个私有草稿（未发布）
	draft, err := svc.Create(CreateDiagramSetRequest{
		Name:   "私有草稿",
		Engine: "mermaid",
		Source: "flowchart TD\nA-->B",
	}, ownerID)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}

	// forkUser 尝试 fork 该私有草稿，应得 ErrNotFound
	if _, err := svc.Fork(forkUserID, draft.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("Fork private diagram err = %v, want ErrNotFound", err)
	}
}

func newDiagramSetServiceTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	db.Callback().Create().Before("gorm:create").Register("diagramset_generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})
	for _, stmt := range []string{
		`CREATE TABLE diagram_sets (
			id text primary key,
			name text not null,
			engine text not null,
			source text not null,
			ir text,
			description text,
			thumbnail text,
			thumbnail_status text not null,
			author text,
			source_kind text not null,
			visibility text not null default 'private',
			summary text,
			slug text,
			status text,
			owner_id text,
			category_id text,
			latest_version_no integer,
			published_version_id text,
			forked_from_id text,
			bound_paradigm_body_snapshot text,
			bound_paradigm_snapshot_engine text,
			bound_paradigm_snapshot_version_no integer,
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
			ir text,
			theme_config text not null default '{}',
			validation_rules text not null default '{}',
			is_default boolean,
			created_by text,
			created_at datetime,
			unique (diagram_set_id, version_no)
		)`,
		`CREATE TABLE users (id text primary key, email text, deleted_at datetime)`,
		`CREATE TABLE diagram_tags (
			diagram_id text not null,
			namespace text not null,
			tag text not null,
			weight real,
			locked boolean,
			primary key (diagram_id, namespace, tag)
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create schema: %v", err)
		}
	}
	return db
}

func containsDiagramID(rows []models.DiagramSet, id uuid.UUID) bool {
	for _, row := range rows {
		if row.ID == id {
			return true
		}
	}
	return false
}

func createDiagramSetForTest(t *testing.T, db *gorm.DB, row models.DiagramSet) models.DiagramSet {
	t.Helper()
	if row.Visibility == "" {
		if row.SourceKind == models.DiagramSourceBuiltin {
			row.Visibility = models.VisibilityPublic
		} else {
			row.Visibility = models.VisibilityPrivate
		}
	}
	if err := db.Create(&row).Error; err != nil {
		t.Fatalf("create diagram set fixture: %v", err)
	}
	return row
}
