package memory

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"github.com/pgvector/pgvector-go"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func newTestStore(t *testing.T, provider EmbeddingProvider) (*Store, *gorm.DB) {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:"+uuid.NewString()+"?mode=memory&cache=shared"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("sqlite db handle: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	createMemoryTestTable(t, db)
	return NewStore(db, provider), db
}

func createMemoryTestTable(t *testing.T, db *gorm.DB) {
	t.Helper()
	if err := db.Exec(`
CREATE TABLE memories (
	id text PRIMARY KEY,
	scope text NOT NULL,
	owner_id text NOT NULL,
	project_id text,
	kind text NOT NULL,
	title text NOT NULL,
	content text NOT NULL,
	source text NOT NULL DEFAULT 'auto',
	embedding vector,
	meta text NOT NULL DEFAULT '{}',
	last_used_at datetime NOT NULL,
	use_count integer NOT NULL DEFAULT 0,
	created_at datetime,
	updated_at datetime
)`).Error; err != nil {
		t.Fatalf("create memories table: %v", err)
	}
}

func TestStoreKeywordFallbackAndConfirmedPriority(t *testing.T) {
	store, _ := newTestStore(t, nil)
	ctx := context.Background()
	owner := uuid.New()

	if _, err := store.Save(ctx, Memory{
		Scope:   ScopeUser,
		OwnerID: owner,
		Kind:    KindNote,
		Title:   "auto hit",
		Content: "shared token",
		Source:  SourceAuto,
	}); err != nil {
		t.Fatalf("save auto: %v", err)
	}
	confirmed, err := store.Save(ctx, Memory{
		Scope:   ScopeUser,
		OwnerID: owner,
		Kind:    KindNote,
		Title:   "confirmed hit",
		Content: "shared token",
		Source:  SourceConfirmed,
	})
	if err != nil {
		t.Fatalf("save confirmed: %v", err)
	}

	got, err := store.Search(ctx, Query{OwnerID: owner, Scope: ScopeUser, Text: "token", Limit: 10})
	if err != nil {
		t.Fatalf("search: %v", err)
	}
	if len(got) != 2 {
		t.Fatalf("search count = %d, want 2", len(got))
	}
	if got[0].ID != confirmed.ID {
		t.Fatalf("confirmed memory should sort first, got %+v", got)
	}
}

func TestStoreVectorSearchThenConfirmedPriority(t *testing.T) {
	provider := &fakeEmbeddingProvider{vectors: map[string][]float32{
		"query": vector1024(1, 0),
	}}
	store, db := newTestStore(t, nil)
	ctx := context.Background()
	owner := uuid.New()

	near, err := store.Save(ctx, Memory{
		Scope:   ScopeUser,
		OwnerID: owner,
		Kind:    KindInsight,
		Title:   "near",
		Content: "semantic near",
		Source:  SourceAuto,
	})
	if err != nil {
		t.Fatalf("save near: %v", err)
	}
	far, err := store.Save(ctx, Memory{
		Scope:   ScopeUser,
		OwnerID: owner,
		Kind:    KindInsight,
		Title:   "far",
		Content: "semantic far",
		Source:  SourceAuto,
	})
	if err != nil {
		t.Fatalf("save far: %v", err)
	}

	vNear := pgvector.NewVector(vector1024(1, 0))
	vFar := pgvector.NewVector(vector1024(0, 1))
	if err := db.Model(&models.Memory{}).Where("id = ?", near.ID).Update("embedding", &vNear).Error; err != nil {
		t.Fatalf("seed near embedding: %v", err)
	}
	if err := db.Model(&models.Memory{}).Where("id = ?", far.ID).Update("embedding", &vFar).Error; err != nil {
		t.Fatalf("seed far embedding: %v", err)
	}

	store.provider = provider
	got, err := store.Search(ctx, Query{OwnerID: owner, Scope: ScopeUser, Text: "query", Limit: 10})
	if err != nil {
		t.Fatalf("vector search: %v", err)
	}
	if len(got) != 2 || got[0].ID != near.ID {
		t.Fatalf("vector order should prefer near memory, got %+v", got)
	}

	if err := store.Promote(ctx, owner, far.ID); err != nil {
		t.Fatalf("promote far: %v", err)
	}
	got, err = store.Search(ctx, Query{OwnerID: owner, Scope: ScopeUser, Text: "query", Limit: 10})
	if err != nil {
		t.Fatalf("vector search after promote: %v", err)
	}
	if got[0].ID != far.ID {
		t.Fatalf("confirmed memory should sort before vector-near auto memory, got %+v", got)
	}
}

func TestStorePromoteAndDelete(t *testing.T) {
	store, _ := newTestStore(t, nil)
	ctx := context.Background()
	owner := uuid.New()
	mem, err := store.Save(ctx, Memory{
		Scope:   ScopeUser,
		OwnerID: owner,
		Kind:    KindNote,
		Title:   "draft",
		Content: "content",
		Source:  SourceAuto,
	})
	if err != nil {
		t.Fatalf("save: %v", err)
	}
	if err := store.Promote(ctx, owner, mem.ID); err != nil {
		t.Fatalf("promote: %v", err)
	}
	list, err := store.List(ctx, Query{OwnerID: owner, Scope: ScopeUser, Limit: 10})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(list) != 1 || list[0].Source != SourceConfirmed {
		t.Fatalf("promoted source = %+v", list)
	}
	if err := store.Delete(ctx, owner, mem.ID); err != nil {
		t.Fatalf("delete: %v", err)
	}
	list, err = store.List(ctx, Query{OwnerID: owner, Scope: ScopeUser, Limit: 10})
	if err != nil {
		t.Fatalf("list after delete: %v", err)
	}
	if len(list) != 0 {
		t.Fatalf("after delete count = %d, want 0", len(list))
	}
}

func TestImportLegacyGlobalIdempotent(t *testing.T) {
	store, db := newTestStore(t, nil)
	ctx := context.Background()
	base := t.TempDir()
	userID := uuid.New().String()
	dir := filepath.Join(base, "global", userID)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatalf("mkdir legacy dir: %v", err)
	}
	payload := map[string]any{
		"id":         "old-1",
		"type":       "preference",
		"user_id":    userID,
		"title":      "旧偏好",
		"content":    "用户喜欢中文报告",
		"tags":       []string{"report"},
		"created_at": time.Now().UTC(),
		"last_used":  time.Now().UTC(),
		"use_count":  2,
	}
	data, _ := json.Marshal(payload)
	if err := os.WriteFile(filepath.Join(dir, "old-1.json"), data, 0o644); err != nil {
		t.Fatalf("write legacy file: %v", err)
	}

	first, err := store.ImportLegacyGlobal(ctx, base, uuid.Nil)
	if err != nil {
		t.Fatalf("first import: %v", err)
	}
	if first.Files != 1 || first.Imported != 1 || first.Existing != 0 {
		t.Fatalf("first import result = %+v", first)
	}
	second, err := store.ImportLegacyGlobal(ctx, base, uuid.Nil)
	if err != nil {
		t.Fatalf("second import: %v", err)
	}
	if second.Files != 1 || second.Imported != 0 || second.Existing != 1 {
		t.Fatalf("second import result = %+v", second)
	}
	var count int64
	if err := db.Model(&models.Memory{}).Count(&count).Error; err != nil {
		t.Fatalf("count memories: %v", err)
	}
	if count != 1 {
		t.Fatalf("memory rows = %d, want 1", count)
	}
}

func TestImportLegacyGlobalFailsClosedOnBadJSON(t *testing.T) {
	store, _ := newTestStore(t, nil)
	base := t.TempDir()
	dir := filepath.Join(base, "global", uuid.New().String())
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatalf("mkdir legacy dir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(dir, "bad.json"), []byte("{"), 0o644); err != nil {
		t.Fatalf("write bad legacy file: %v", err)
	}
	if _, err := store.ImportLegacyGlobal(context.Background(), base, uuid.Nil); err == nil {
		t.Fatalf("bad legacy JSON must fail closed")
	}
}

func TestImportLegacyGlobalAssignsGlobalDirToPlatformOwner(t *testing.T) {
	store, db := newTestStore(t, nil)
	ctx := context.Background()
	base := t.TempDir()
	dir := filepath.Join(base, "global", "global")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatalf("mkdir legacy dir: %v", err)
	}
	payload := map[string]any{
		"id":         "global-1",
		"type":       "note",
		"user_id":    "global",
		"title":      "平台记忆",
		"content":    "平台默认偏好",
		"created_at": time.Now().UTC(),
	}
	data, _ := json.Marshal(payload)
	if err := os.WriteFile(filepath.Join(dir, "global-1.json"), data, 0o644); err != nil {
		t.Fatalf("write legacy file: %v", err)
	}

	platformOwnerID := uuid.New()
	result, err := store.ImportLegacyGlobal(ctx, base, platformOwnerID)
	if err != nil {
		t.Fatalf("import global legacy memory: %v", err)
	}
	if result.Imported != 1 {
		t.Fatalf("imported = %d, want 1", result.Imported)
	}
	var row models.Memory
	if err := db.First(&row).Error; err != nil {
		t.Fatalf("load imported memory: %v", err)
	}
	if row.OwnerID != platformOwnerID {
		t.Fatalf("owner_id = %s, want platform owner %s", row.OwnerID, platformOwnerID)
	}
	if row.OwnerID == OwnerIDFromLegacyString("global") {
		t.Fatalf("owner_id still uses legacy global pseudo owner %s", row.OwnerID)
	}
}

type fakeEmbeddingProvider struct {
	vectors map[string][]float32
}

func (p *fakeEmbeddingProvider) Name() string    { return "fake" }
func (p *fakeEmbeddingProvider) Available() bool { return true }
func (p *fakeEmbeddingProvider) Dimensions() int { return EmbeddingDimensions }
func (p *fakeEmbeddingProvider) Embed(_ context.Context, texts []string) ([][]float32, error) {
	out := make([][]float32, len(texts))
	for i, text := range texts {
		if v, ok := p.vectors[text]; ok {
			out[i] = v
		} else {
			out[i] = vector1024(0, 1)
		}
	}
	return out, nil
}

func vector1024(first, second float32) []float32 {
	v := make([]float32, EmbeddingDimensions)
	v[0] = first
	v[1] = second
	return v
}
