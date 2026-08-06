package tools

import (
	"context"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	memstore "github.com/quboliu/code-scalpel/backend/pkg/memory"
)

func newMemoryToolStore(t *testing.T) *memstore.Store {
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
	return memstore.NewStore(db, nil)
}

func TestMemoryToolsLegacyParametersRemainCompatible(t *testing.T) {
	store := newMemoryToolStore(t)
	owner := uuid.New()
	ctx := agent.WithActorUserID(context.Background(), owner)

	save := &SaveMemoryTool{Store: store}
	if _, err := save.Execute(ctx, map[string]any{
		"title":   "输出偏好",
		"content": "用户偏好新加坡中文",
		"type":    "preference",
		"tags":    []any{"language"},
	}); err != nil {
		t.Fatalf("save legacy params: %v", err)
	}

	recall := &RecallMemoryTool{Store: store}
	got, err := recall.Execute(ctx, map[string]any{"query": "新加坡中文", "limit": 10})
	if err != nil {
		t.Fatalf("recall legacy params: %v", err)
	}
	resp := got.(map[string]any)
	if resp["count"].(int) != 1 {
		t.Fatalf("recall count = %+v", resp)
	}
}

func TestMemoryToolsProjectScope(t *testing.T) {
	store := newMemoryToolStore(t)
	owner := uuid.New()
	projectID := uuid.New()
	ctx := agent.WithActorUserID(context.Background(), owner)

	save := &SaveMemoryTool{Store: store}
	if _, err := save.Execute(ctx, map[string]any{
		"title":      "项目结论",
		"content":    "该项目采用事件溯源",
		"kind":       "conclusion",
		"scope":      "project",
		"project_id": projectID.String(),
		"source":     "auto",
	}); err != nil {
		t.Fatalf("save project memory: %v", err)
	}

	recall := &RecallMemoryTool{Store: store}
	got, err := recall.Execute(ctx, map[string]any{
		"query":      "事件溯源",
		"scope":      "project",
		"project_id": projectID.String(),
		"limit":      10,
	})
	if err != nil {
		t.Fatalf("recall project memory: %v", err)
	}
	resp := got.(map[string]any)
	if resp["count"].(int) != 1 {
		t.Fatalf("recall project count = %+v", resp)
	}
}
