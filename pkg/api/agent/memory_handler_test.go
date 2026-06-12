package agent

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
)

func TestMemoryAPIListPromoteAndDeletePGMemories(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db := newMemoryAPITestDB(t)
	store := memorycore.NewStore(db, nil)
	ownerID := uuid.New()
	projectID := uuid.New()
	mem, err := store.Save(context.Background(), memorycore.Memory{
		Scope:     memorycore.ScopeProject,
		OwnerID:   ownerID,
		ProjectID: &projectID,
		Kind:      memorycore.KindConclusion,
		Title:     "结论",
		Content:   "内容",
		Source:    memorycore.SourceAuto,
	})
	if err != nil {
		t.Fatalf("save memory: %v", err)
	}

	router := gin.New()
	handler := NewHandler(nil).WithMemoryStore(store)
	handler.RegisterRoutes(router.Group("/api/v1"), func(c *gin.Context) {
		c.Set(middleware.ContextKeyUserID, ownerID)
		c.Next()
	})

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/v1/agent/memory?scope=project&kind=conclusion", nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("list status = %d body=%s", rec.Code, rec.Body.String())
	}
	var list struct {
		Memories []pgMemoryResponse `json:"memories"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if len(list.Memories) != 1 || list.Memories[0].Scope != "project" || list.Memories[0].Kind != "conclusion" {
		t.Fatalf("unexpected list response: %+v", list.Memories)
	}

	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPost, "/api/v1/agent/memory/"+mem.ID.String()+"/promote", nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("promote status = %d body=%s", rec.Code, rec.Body.String())
	}
	var row models.Memory
	if err := db.First(&row, "id = ?", mem.ID).Error; err != nil {
		t.Fatalf("load promoted memory: %v", err)
	}
	if row.Source != string(memorycore.SourceConfirmed) {
		t.Fatalf("source = %q, want confirmed", row.Source)
	}

	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodDelete, "/api/v1/agent/memory/"+mem.ID.String(), nil)
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("delete status = %d body=%s", rec.Code, rec.Body.String())
	}
	var count int64
	if err := db.Model(&models.Memory{}).Count(&count).Error; err != nil {
		t.Fatalf("count memories: %v", err)
	}
	if count != 0 {
		t.Fatalf("memory count = %d, want 0", count)
	}
}

func newMemoryAPITestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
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
	return db
}
