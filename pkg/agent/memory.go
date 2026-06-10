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

// MemoryType classifies a memory entry.
type MemoryType string

const (
	MemoryProjectInsight  MemoryType = "project_insight"  // project-level findings
	MemoryAnalysisPattern MemoryType = "analysis_pattern" // user's analysis preferences
	MemoryEntityNote      MemoryType = "entity_note"      // note about a specific entity
)

// MemoryEntry is a single persisted memory.
type MemoryEntry struct {
	ID        string     `json:"id"`
	Type      MemoryType `json:"type"`
	Title     string     `json:"title"`
	Content   string     `json:"content"`
	ProjectID string     `json:"project_id"`
	Tags      []string   `json:"tags,omitempty"`
	CreatedAt time.Time  `json:"created_at"`
	LastUsed  time.Time  `json:"last_used"`
	UseCount  int        `json:"use_count"`
}

// MemoryStore persists and retrieves memory entries.
type MemoryStore interface {
	Save(entry MemoryEntry) error
	Search(projectID, query string, limit int) ([]MemoryEntry, error)
	List(projectID string) ([]MemoryEntry, error)
	ListAll() ([]MemoryEntry, error) // cross-project listing
	Delete(id string) error
	Touch(id string) error // update LastUsed and UseCount
}

// FileMemoryStore implements MemoryStore using the filesystem.
// Layout: basePath/<projectID>/<id>.json
type FileMemoryStore struct {
	basePath string
}

// NewFileMemoryStore creates a file-based memory store.
func NewFileMemoryStore(basePath string) *FileMemoryStore {
	return &FileMemoryStore{basePath: basePath}
}

func (s *FileMemoryStore) projectDir(projectID string) string {
	if projectID == "" {
		return filepath.Join(s.basePath, "_global")
	}
	return filepath.Join(s.basePath, projectID)
}

func (s *FileMemoryStore) entryPath(projectID, id string) string {
	return filepath.Join(s.projectDir(projectID), id+".json")
}

func (s *FileMemoryStore) Save(entry MemoryEntry) error {
	dir := s.projectDir(entry.ProjectID)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("create memory dir: %w", err)
	}
	data, err := json.MarshalIndent(entry, "", "  ")
	if err != nil {
		return fmt.Errorf("marshal memory: %w", err)
	}
	return os.WriteFile(s.entryPath(entry.ProjectID, entry.ID), data, 0644)
}

func (s *FileMemoryStore) Search(projectID, query string, limit int) ([]MemoryEntry, error) {
	all, err := s.List(projectID)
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
	var matches []MemoryEntry
	for i := range all {
		e := all[i]
		if strings.Contains(strings.ToLower(e.Title), query) ||
			strings.Contains(strings.ToLower(e.Content), query) ||
			containsAny(e.Tags, query) {
			matches = append(matches, e)
		}
	}

	// Sort by relevance: use count descending, then recency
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

func (s *FileMemoryStore) List(projectID string) ([]MemoryEntry, error) {
	dir := s.projectDir(projectID)
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, fmt.Errorf("list memories: %w", err)
	}

	var result []MemoryEntry
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		var entry MemoryEntry
		if json.Unmarshal(data, &entry) == nil {
			result = append(result, entry)
		}
	}

	// Sort by creation time descending
	sort.Slice(result, func(i, j int) bool {
		return result[i].CreatedAt.After(result[j].CreatedAt)
	})
	return result, nil
}

func (s *FileMemoryStore) ListAll() ([]MemoryEntry, error) {
	projectDirs, err := os.ReadDir(s.basePath)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, fmt.Errorf("list memory projects: %w", err)
	}
	var result []MemoryEntry
	for _, pd := range projectDirs {
		if !pd.IsDir() {
			continue
		}
		entries, err := s.List(pd.Name())
		if err != nil {
			continue
		}
		result = append(result, entries...)
	}
	sort.Slice(result, func(i, j int) bool {
		return result[i].CreatedAt.After(result[j].CreatedAt)
	})
	return result, nil
}

func (s *FileMemoryStore) Delete(id string) error {
	// Need to find the project — scan all project dirs
	entries, err := os.ReadDir(s.basePath)
	if err != nil {
		return err
	}
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		path := s.entryPath(e.Name(), id)
		if _, err := os.Stat(path); err == nil {
			return os.Remove(path)
		}
	}
	return fmt.Errorf("memory not found: %s", id)
}

func (s *FileMemoryStore) Touch(id string) error {
	entries, err := os.ReadDir(s.basePath)
	if err != nil {
		return err
	}
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		path := s.entryPath(e.Name(), id)
		data, err := os.ReadFile(path)
		if err != nil {
			continue
		}
		var entry MemoryEntry
		if json.Unmarshal(data, &entry) != nil {
			continue
		}
		entry.LastUsed = time.Now()
		entry.UseCount++
		updated, _ := json.MarshalIndent(entry, "", "  ")
		return os.WriteFile(path, updated, 0644)
	}
	return fmt.Errorf("memory not found: %s", id)
}

func containsAny(tags []string, query string) bool {
	for _, tag := range tags {
		if strings.Contains(strings.ToLower(tag), query) {
			return true
		}
	}
	return false
}
