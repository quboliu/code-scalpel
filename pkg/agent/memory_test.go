package agent

import (
	"testing"
	"time"
)

func TestFileMemoryStore_SaveAndList(t *testing.T) {
	store := NewFileMemoryStore(t.TempDir())

	entry := MemoryEntry{
		ID:        "mem-1",
		Type:      MemoryProjectInsight,
		Title:     "循环依赖问题",
		Content:   "pkg/a 和 pkg/b 之间存在循环依赖",
		ProjectID: "proj-1",
		Tags:      []string{"architecture", "circular-deps"},
		CreatedAt: time.Now(),
		LastUsed:  time.Now(),
	}

	if err := store.Save(entry); err != nil {
		t.Fatalf("save error: %v", err)
	}

	list, err := store.List("proj-1")
	if err != nil {
		t.Fatalf("list error: %v", err)
	}
	if len(list) != 1 {
		t.Fatalf("expected 1 entry, got %d", len(list))
	}
	if list[0].Title != "循环依赖问题" {
		t.Errorf("title: got %s", list[0].Title)
	}
}

func TestFileMemoryStore_Search(t *testing.T) {
	store := NewFileMemoryStore(t.TempDir())

	entries := []MemoryEntry{
		{ID: "m1", Type: MemoryProjectInsight, Title: "循环依赖", Content: "a ↔ b", ProjectID: "p1", CreatedAt: time.Now(), LastUsed: time.Now()},
		{ID: "m2", Type: MemoryProjectInsight, Title: "高复杂度", Content: "func X 复杂度 30", ProjectID: "p1", CreatedAt: time.Now(), LastUsed: time.Now()},
		{ID: "m3", Type: MemoryEntityNote, Title: "pkg/agent", Content: "核心模块", ProjectID: "p1", Tags: []string{"core"}, CreatedAt: time.Now(), LastUsed: time.Now()},
	}
	for _, e := range entries {
		store.Save(e)
	}

	// Search by title
	matches, _ := store.Search("p1", "循环", 10)
	if len(matches) != 1 || matches[0].ID != "m1" {
		t.Errorf("search '循环': got %d matches", len(matches))
	}

	// Search by content
	matches, _ = store.Search("p1", "复杂度", 10)
	if len(matches) != 1 || matches[0].ID != "m2" {
		t.Errorf("search '复杂度': got %d matches", len(matches))
	}

	// Search by tag
	matches, _ = store.Search("p1", "core", 10)
	if len(matches) != 1 || matches[0].ID != "m3" {
		t.Errorf("search 'core': got %d matches", len(matches))
	}

	// Empty query returns all
	matches, _ = store.Search("p1", "", 10)
	if len(matches) != 3 {
		t.Errorf("empty query: got %d, want 3", len(matches))
	}
}

func TestFileMemoryStore_Touch(t *testing.T) {
	store := NewFileMemoryStore(t.TempDir())

	entry := MemoryEntry{
		ID:        "m1",
		Type:      MemoryProjectInsight,
		Title:     "test",
		Content:   "content",
		ProjectID: "p1",
		CreatedAt: time.Now(),
		LastUsed:  time.Now().Add(-time.Hour),
		UseCount:  5,
	}
	store.Save(entry)

	if err := store.Touch("m1"); err != nil {
		t.Fatalf("touch error: %v", err)
	}

	list, _ := store.List("p1")
	if list[0].UseCount != 6 {
		t.Errorf("use count: got %d, want 6", list[0].UseCount)
	}
}

func TestFileMemoryStore_Delete(t *testing.T) {
	store := NewFileMemoryStore(t.TempDir())

	store.Save(MemoryEntry{ID: "m1", ProjectID: "p1", CreatedAt: time.Now(), LastUsed: time.Now()})
	store.Save(MemoryEntry{ID: "m2", ProjectID: "p1", CreatedAt: time.Now(), LastUsed: time.Now()})

	if err := store.Delete("m1"); err != nil {
		t.Fatalf("delete error: %v", err)
	}

	list, _ := store.List("p1")
	if len(list) != 1 {
		t.Errorf("after delete: got %d entries, want 1", len(list))
	}
}

func TestFileMemoryStore_ListEmptyProject(t *testing.T) {
	store := NewFileMemoryStore(t.TempDir())

	list, err := store.List("nonexistent")
	if err != nil {
		t.Fatalf("list nonexistent: %v", err)
	}
	if len(list) != 0 {
		t.Errorf("expected empty list, got %d", len(list))
	}
}
