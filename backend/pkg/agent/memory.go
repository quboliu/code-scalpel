package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"

	memstore "github.com/quboliu/code-scalpel/backend/pkg/memory"
)

// MemoryType classifies a memory entry exposed by the legacy agent API.
type MemoryType string

const (
	MemoryProjectInsight  MemoryType = "project_insight"
	MemoryAnalysisPattern MemoryType = "analysis_pattern"
	MemoryEntityNote      MemoryType = "entity_note"
)

// MemoryEntry is the agent-facing DTO kept for API compatibility.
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

// MemoryStore is the agent loop's owner-scoped memory seam.
type MemoryStore interface {
	Save(ctx context.Context, ownerID uuid.UUID, entry MemoryEntry) error
	Search(ctx context.Context, ownerID uuid.UUID, projectID, query string, limit int) ([]MemoryEntry, error)
	List(ctx context.Context, ownerID uuid.UUID, projectID string) ([]MemoryEntry, error)
	ListAll(ctx context.Context, ownerID uuid.UUID) ([]MemoryEntry, error)
	Delete(ctx context.Context, ownerID uuid.UUID, id string) error
	Touch(ctx context.Context, ownerID uuid.UUID, id string) error
}

// PGMemoryStore adapts pkg/memory.Store to the agent legacy DTO.
type PGMemoryStore struct {
	store *memstore.Store
}

func NewPGMemoryStore(store *memstore.Store) *PGMemoryStore {
	return &PGMemoryStore{store: store}
}

func memoryOwnerFromContext(ctx context.Context) (uuid.UUID, bool) {
	if ownerID, ok := ActorUserIDFromContext(ctx); ok {
		return ownerID, true
	}
	return uuid.Nil, false
}

func (s *PGMemoryStore) Save(ctx context.Context, ownerID uuid.UUID, entry MemoryEntry) error {
	if s == nil || s.store == nil {
		return fmt.Errorf("memory store not enabled")
	}
	id, _ := uuid.Parse(entry.ID)
	var projectID *uuid.UUID
	scope := memstore.ScopeUser
	if entry.ProjectID != "" {
		if parsed, err := uuid.Parse(entry.ProjectID); err == nil && parsed != uuid.Nil {
			projectID = &parsed
			scope = memstore.ScopeProject
		}
	}
	_, err := s.store.Save(ctx, memstore.Memory{
		ID:         id,
		Scope:      scope,
		OwnerID:    ownerID,
		ProjectID:  projectID,
		Kind:       kindFromAgentType(entry.Type),
		Title:      entry.Title,
		Content:    entry.Content,
		Source:     memstore.SourceAuto,
		LastUsedAt: entry.LastUsed,
		UseCount:   entry.UseCount,
		CreatedAt:  entry.CreatedAt,
		UpdatedAt:  entry.CreatedAt,
		Meta: map[string]any{
			"agent_type": string(entry.Type),
			"tags":       entry.Tags,
		},
	})
	if err != nil {
		return err
	}
	return nil
}

func (s *PGMemoryStore) Search(ctx context.Context, ownerID uuid.UUID, projectID, query string, limit int) ([]MemoryEntry, error) {
	q := memstore.Query{OwnerID: ownerID, Scope: memstore.ScopeUser, Text: query, Limit: limit}
	if projectID != "" {
		if parsed, err := uuid.Parse(projectID); err == nil && parsed != uuid.Nil {
			q.Scope = memstore.ScopeProject
			q.ProjectID = &parsed
		}
	}
	memories, err := s.store.Search(ctx, q)
	if err != nil {
		return nil, err
	}
	return memoriesToAgent(memories), nil
}

func (s *PGMemoryStore) List(ctx context.Context, ownerID uuid.UUID, projectID string) ([]MemoryEntry, error) {
	q := memstore.Query{OwnerID: ownerID, Scope: memstore.ScopeUser, Limit: 100}
	if projectID != "" {
		if parsed, err := uuid.Parse(projectID); err == nil && parsed != uuid.Nil {
			q.Scope = memstore.ScopeProject
			q.ProjectID = &parsed
		}
	}
	memories, err := s.store.List(ctx, q)
	if err != nil {
		return nil, err
	}
	return memoriesToAgent(memories), nil
}

func (s *PGMemoryStore) ListAll(ctx context.Context, ownerID uuid.UUID) ([]MemoryEntry, error) {
	memories, err := s.store.ListAll(ctx, ownerID, 100)
	if err != nil {
		return nil, err
	}
	return memoriesToAgent(memories), nil
}

func (s *PGMemoryStore) Delete(ctx context.Context, ownerID uuid.UUID, id string) error {
	parsed, err := uuid.Parse(id)
	if err != nil {
		return fmt.Errorf("invalid memory id: %w", err)
	}
	return s.store.Delete(ctx, ownerID, parsed)
}

func (s *PGMemoryStore) Touch(ctx context.Context, ownerID uuid.UUID, id string) error {
	parsed, err := uuid.Parse(id)
	if err != nil {
		return fmt.Errorf("invalid memory id: %w", err)
	}
	return s.store.Touch(ctx, ownerID, parsed)
}

func memoriesToAgent(memories []memstore.Memory) []MemoryEntry {
	out := make([]MemoryEntry, len(memories))
	for i := range memories {
		out[i] = memoryToAgent(memories[i])
	}
	return out
}

func memoryToAgent(mem memstore.Memory) MemoryEntry {
	projectID := ""
	if mem.ProjectID != nil {
		projectID = mem.ProjectID.String()
	}
	tags := stringSliceFromMeta(mem.Meta, "tags")
	agentType := MemoryType(stringFromMeta(mem.Meta, "agent_type"))
	if agentType == "" {
		agentType = agentTypeFromKind(mem.Kind)
	}
	return MemoryEntry{
		ID:        mem.ID.String(),
		Type:      agentType,
		Title:     mem.Title,
		Content:   mem.Content,
		ProjectID: projectID,
		Tags:      tags,
		CreatedAt: mem.CreatedAt,
		LastUsed:  mem.LastUsedAt,
		UseCount:  mem.UseCount,
	}
}

func kindFromAgentType(t MemoryType) memstore.Kind {
	switch t {
	case MemoryProjectInsight:
		return memstore.KindInsight
	case MemoryAnalysisPattern:
		return memstore.KindPreference
	case MemoryEntityNote:
		return memstore.KindNote
	default:
		return memstore.KindNote
	}
}

func agentTypeFromKind(kind memstore.Kind) MemoryType {
	switch kind {
	case memstore.KindInsight, memstore.KindConclusion:
		return MemoryProjectInsight
	case memstore.KindPreference, memstore.KindCorrection:
		return MemoryAnalysisPattern
	default:
		return MemoryEntityNote
	}
}

func stringFromMeta(meta map[string]any, key string) string {
	if meta == nil {
		return ""
	}
	if s, ok := meta[key].(string); ok {
		return s
	}
	return ""
}

func stringSliceFromMeta(meta map[string]any, key string) []string {
	if meta == nil {
		return nil
	}
	switch raw := meta[key].(type) {
	case []string:
		return raw
	case []any:
		out := make([]string, 0, len(raw))
		for _, item := range raw {
			if s, ok := item.(string); ok {
				out = append(out, s)
			}
		}
		return out
	case string:
		var out []string
		if json.Unmarshal([]byte(raw), &out) == nil {
			return out
		}
	}
	return nil
}
