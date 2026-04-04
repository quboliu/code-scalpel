package agent

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// GlobalMemoryType classifies a global memory entry.
type GlobalMemoryType string

const (
	GlobalMemoryPreference GlobalMemoryType = "preference"     // user preferences
	GlobalMemoryInsight    GlobalMemoryType = "insight"         // cross-project insights
	GlobalMemoryNote       GlobalMemoryType = "note"            // general notes
	GlobalMemoryContext    GlobalMemoryType = "context"          // conversation context
)

// GlobalMemoryEntry is a user-level (not project-level) memory entry.
type GlobalMemoryEntry struct {
	ID        string           `json:"id"`
	Type      GlobalMemoryType `json:"type"`
	UserID    string           `json:"user_id"`
	Title     string           `json:"title"`
	Content   string           `json:"content"`
	Tags      []string         `json:"tags,omitempty"`
	CreatedAt time.Time        `json:"created_at"`
	LastUsed  time.Time        `json:"last_used"`
	UseCount  int              `json:"use_count"`
}

// GlobalMemoryStore persists user-level (cross-project) memories.
// Layout: basePath/global/<userID>/<id>.json
type GlobalMemoryStore struct {
	basePath string
}

// NewGlobalMemoryStore creates a global memory store.
func NewGlobalMemoryStore(basePath string) *GlobalMemoryStore {
	return &GlobalMemoryStore{basePath: basePath}
}

func (s *GlobalMemoryStore) userDir(userID string) string {
	return filepath.Join(s.basePath, "global", userID)
}

func (s *GlobalMemoryStore) entryPath(userID, id string) string {
	return filepath.Join(s.userDir(userID), id+".json")
}

// Save persists a global memory entry.
func (s *GlobalMemoryStore) Save(entry GlobalMemoryEntry) error {
	dir := s.userDir(entry.UserID)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("create global memory dir: %w", err)
	}
	data, err := json.MarshalIndent(entry, "", "  ")
	if err != nil {
		return fmt.Errorf("marshal global memory: %w", err)
	}
	return os.WriteFile(s.entryPath(entry.UserID, entry.ID), data, 0644)
}

// Search finds relevant global memories for a user by keyword matching.
func (s *GlobalMemoryStore) Search(userID, query string, limit int) ([]GlobalMemoryEntry, error) {
	all, err := s.List(userID)
	if err != nil {
		return nil, err
	}
	if query == "" {
		if limit > 0 && len(all) > limit {
			return all[:limit], nil
		}
		return all, nil
	}

	query = strings.ToLower(query)
	var matches []GlobalMemoryEntry
	for _, e := range all {
		if strings.Contains(strings.ToLower(e.Title), query) ||
			strings.Contains(strings.ToLower(e.Content), query) ||
			containsAny(e.Tags, query) {
			matches = append(matches, e)
		}
	}

	sort.Slice(matches, func(i, j int) bool {
		if matches[i].UseCount != matches[j].UseCount {
			return matches[i].UseCount > matches[j].UseCount
		}
		return matches[i].LastUsed.After(matches[j].LastUsed)
	})

	if limit > 0 && len(matches) > limit {
		matches = matches[:limit]
	}
	return matches, nil
}

// List returns all global memories for a user.
func (s *GlobalMemoryStore) List(userID string) ([]GlobalMemoryEntry, error) {
	dir := s.userDir(userID)
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, fmt.Errorf("list global memories: %w", err)
	}

	var result []GlobalMemoryEntry
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		var entry GlobalMemoryEntry
		if json.Unmarshal(data, &entry) == nil {
			result = append(result, entry)
		}
	}

	sort.Slice(result, func(i, j int) bool {
		return result[i].CreatedAt.After(result[j].CreatedAt)
	})
	return result, nil
}

// Delete removes a global memory entry.
func (s *GlobalMemoryStore) Delete(userID, id string) error {
	path := s.entryPath(userID, id)
	if _, err := os.Stat(path); os.IsNotExist(err) {
		return fmt.Errorf("global memory not found: %s", id)
	}
	return os.Remove(path)
}

// Touch updates LastUsed and increments UseCount.
func (s *GlobalMemoryStore) Touch(userID, id string) error {
	path := s.entryPath(userID, id)
	data, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("global memory not found: %s", id)
	}
	var entry GlobalMemoryEntry
	if err := json.Unmarshal(data, &entry); err != nil {
		return err
	}
	entry.LastUsed = time.Now()
	entry.UseCount++
	updated, _ := json.MarshalIndent(entry, "", "  ")
	return os.WriteFile(path, updated, 0644)
}
