package memory

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/pgvector/pgvector-go"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const EmbeddingDimensions = 1024

type Scope string

const (
	ScopeUser    Scope = "user"
	ScopeProject Scope = "project"
)

type Kind string

const (
	KindPreference Kind = "preference"
	KindInsight    Kind = "insight"
	KindCorrection Kind = "correction"
	KindConclusion Kind = "conclusion"
	KindNote       Kind = "note"
)

type Source string

const (
	SourceAuto      Source = "auto"
	SourceConfirmed Source = "confirmed"
)

type EmbeddingProvider interface {
	Name() string
	Available() bool
	Embed(ctx context.Context, texts []string) ([][]float32, error)
	Dimensions() int
}

type Memory struct {
	ID         uuid.UUID      `json:"id"`
	Scope      Scope          `json:"scope"`
	OwnerID    uuid.UUID      `json:"owner_id"`
	ProjectID  *uuid.UUID     `json:"project_id,omitempty"`
	Kind       Kind           `json:"kind"`
	Title      string         `json:"title"`
	Content    string         `json:"content"`
	Source     Source         `json:"source"`
	Meta       map[string]any `json:"meta,omitempty"`
	LastUsedAt time.Time      `json:"last_used_at"`
	UseCount   int            `json:"use_count"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
}

type Query struct {
	OwnerID   uuid.UUID
	Scope     Scope
	ProjectID *uuid.UUID
	Text      string
	Kind      Kind
	Limit     int
}

type ImportResult struct {
	Files    int
	Imported int
	Existing int
}

type Store struct {
	db       *gorm.DB
	provider EmbeddingProvider
	logger   *slog.Logger
}

func NewStore(db *gorm.DB, provider EmbeddingProvider) *Store {
	return &Store{db: db, provider: provider, logger: slog.Default()}
}

func EnsurePostgresIndexes(db *gorm.DB) error {
	if db == nil || db.Dialector.Name() != "postgres" {
		return nil
	}
	stmts := []string{
		`CREATE INDEX IF NOT EXISTS idx_memories_embedding_hnsw
			ON memories USING hnsw (embedding vector_cosine_ops)
			WHERE embedding IS NOT NULL`,
		`CREATE UNIQUE INDEX IF NOT EXISTS idx_memories_import_key
			ON memories ((meta->>'import_key'))
			WHERE meta ? 'import_key'`,
	}
	for _, stmt := range stmts {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) Save(ctx context.Context, mem Memory) (Memory, error) {
	if s == nil || s.db == nil {
		return Memory{}, errors.New("memory store is not configured")
	}
	if mem.ID == uuid.Nil {
		mem.ID = uuid.New()
	}
	if mem.Source == "" {
		mem.Source = SourceAuto
	}
	if mem.Kind == "" {
		mem.Kind = KindNote
	}
	now := time.Now().UTC()
	if mem.CreatedAt.IsZero() {
		mem.CreatedAt = now
	}
	if mem.UpdatedAt.IsZero() {
		mem.UpdatedAt = mem.CreatedAt
	}
	if mem.LastUsedAt.IsZero() {
		mem.LastUsedAt = mem.CreatedAt
	}
	row, err := memoryToModel(mem)
	if err != nil {
		return Memory{}, err
	}
	if err := s.db.WithContext(ctx).Create(&row).Error; err != nil {
		return Memory{}, fmt.Errorf("save memory: %w", err)
	}
	s.backfillEmbeddingAsync(row.ID, row.Title+"\n"+row.Content)
	return modelToMemory(row), nil
}

func (s *Store) Promote(ctx context.Context, ownerID, id uuid.UUID) error {
	if ownerID == uuid.Nil || id == uuid.Nil {
		return errors.New("owner_id and id are required")
	}
	res := s.db.WithContext(ctx).Model(&models.Memory{}).
		Where("id = ? AND owner_id = ?", id, ownerID).
		Updates(map[string]any{"source": string(SourceConfirmed), "updated_at": time.Now().UTC()})
	if res.Error != nil {
		return fmt.Errorf("promote memory: %w", res.Error)
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (s *Store) Delete(ctx context.Context, ownerID, id uuid.UUID) error {
	if ownerID == uuid.Nil || id == uuid.Nil {
		return errors.New("owner_id and id are required")
	}
	res := s.db.WithContext(ctx).Where("id = ? AND owner_id = ?", id, ownerID).Delete(&models.Memory{})
	if res.Error != nil {
		return fmt.Errorf("delete memory: %w", res.Error)
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (s *Store) Touch(ctx context.Context, ownerID, id uuid.UUID) error {
	res := s.db.WithContext(ctx).Model(&models.Memory{}).
		Where("id = ? AND owner_id = ?", id, ownerID).
		Updates(map[string]any{
			"last_used_at": time.Now().UTC(),
			"use_count":    gorm.Expr("use_count + 1"),
		})
	if res.Error != nil {
		return fmt.Errorf("touch memory: %w", res.Error)
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (s *Store) Search(ctx context.Context, q Query) ([]Memory, error) {
	if q.Limit <= 0 {
		q.Limit = 10
	}
	if q.OwnerID == uuid.Nil {
		return nil, errors.New("owner_id is required")
	}
	if q.Scope == "" {
		q.Scope = ScopeUser
	}
	if canUseProvider(s.provider) && strings.TrimSpace(q.Text) != "" {
		memories, err := s.vectorSearch(ctx, q)
		if err != nil && s.logger != nil {
			s.logger.Warn("memory: vector search degraded to keyword", "error", err)
		}
		if err == nil && len(memories) > 0 {
			return memories, nil
		}
	}
	return s.keywordSearch(ctx, q)
}

func (s *Store) List(ctx context.Context, q Query) ([]Memory, error) {
	q.Text = ""
	return s.keywordSearch(ctx, q)
}

func (s *Store) ListAll(ctx context.Context, ownerID uuid.UUID, limit int) ([]Memory, error) {
	if ownerID == uuid.Nil {
		return nil, errors.New("owner_id is required")
	}
	if limit <= 0 {
		limit = 100
	}
	var rows []models.Memory
	err := s.db.WithContext(ctx).Where("owner_id = ?", ownerID).
		Order(sourcePriorityOrder(s.db) + ", created_at DESC").
		Limit(limit).
		Find(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("list all memories: %w", err)
	}
	return modelsToMemories(rows), nil
}

func (s *Store) vectorSearch(ctx context.Context, q Query) ([]Memory, error) {
	vecs, err := s.provider.Embed(ctx, []string{q.Text})
	if err != nil {
		return nil, err
	}
	if len(vecs) != 1 || len(vecs[0]) != EmbeddingDimensions {
		return nil, fmt.Errorf("embedding dimension mismatch: got %d want %d", firstVectorLen(vecs), EmbeddingDimensions)
	}
	if s.db.Dialector.Name() != "postgres" {
		return s.vectorSearchInProcess(ctx, q, vecs[0])
	}
	query := s.baseQuery(ctx, q).Where("embedding IS NOT NULL")
	if q.Kind != "" {
		query = query.Where("kind = ?", string(q.Kind))
	}
	var rows []models.Memory
	err = query.
		Order(clause.Expr{
			SQL:  sourcePriorityOrder(s.db) + ", embedding <=> ? ASC, created_at DESC",
			Vars: []any{pgvector.NewVector(vecs[0])},
		}).
		Limit(q.Limit).
		Find(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("vector search memories: %w", err)
	}
	return modelsToMemories(rows), nil
}

func (s *Store) vectorSearchInProcess(ctx context.Context, q Query, vec []float32) ([]Memory, error) {
	var rows []models.Memory
	query := s.baseQuery(ctx, q).Where("embedding IS NOT NULL")
	if q.Kind != "" {
		query = query.Where("kind = ?", string(q.Kind))
	}
	if err := query.Find(&rows).Error; err != nil {
		return nil, err
	}
	sort.SliceStable(rows, func(i, j int) bool {
		if rows[i].Source != rows[j].Source {
			return rows[i].Source == string(SourceConfirmed)
		}
		return cosineDistance(rows[i].Embedding.Slice(), vec) < cosineDistance(rows[j].Embedding.Slice(), vec)
	})
	if len(rows) > q.Limit {
		rows = rows[:q.Limit]
	}
	return modelsToMemories(rows), nil
}

func (s *Store) keywordSearch(ctx context.Context, q Query) ([]Memory, error) {
	query := s.baseQuery(ctx, q)
	if q.Kind != "" {
		query = query.Where("kind = ?", string(q.Kind))
	}
	if text := strings.ToLower(strings.TrimSpace(q.Text)); text != "" {
		like := "%" + text + "%"
		query = query.Where("LOWER(title) LIKE ? OR LOWER(content) LIKE ? OR LOWER(kind) LIKE ?", like, like, like)
	}
	var rows []models.Memory
	err := query.Order(sourcePriorityOrder(s.db) + ", use_count DESC, last_used_at DESC, created_at DESC").
		Limit(q.Limit).
		Find(&rows).Error
	if err != nil {
		return nil, fmt.Errorf("keyword search memories: %w", err)
	}
	return modelsToMemories(rows), nil
}

func (s *Store) baseQuery(ctx context.Context, q Query) *gorm.DB {
	query := s.db.WithContext(ctx).Model(&models.Memory{}).Where("owner_id = ? AND scope = ?", q.OwnerID, string(q.Scope))
	if q.Scope == ScopeProject && q.ProjectID != nil {
		query = query.Where("project_id = ?", *q.ProjectID)
	}
	return query
}

func (s *Store) backfillEmbeddingAsync(id uuid.UUID, text string) {
	if !canUseProvider(s.provider) {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if err := s.backfillEmbedding(ctx, id, text); err != nil && s.logger != nil {
			s.logger.Warn("memory: embedding backfill skipped", "memory_id", id, "error", err)
		}
	}()
}

func (s *Store) backfillEmbedding(ctx context.Context, id uuid.UUID, text string) error {
	if !canUseProvider(s.provider) {
		return nil
	}
	vecs, err := s.provider.Embed(ctx, []string{text})
	if err != nil {
		return err
	}
	if len(vecs) != 1 || len(vecs[0]) != EmbeddingDimensions {
		return fmt.Errorf("embedding dimension mismatch: got %d want %d", firstVectorLen(vecs), EmbeddingDimensions)
	}
	vec := pgvector.NewVector(vecs[0])
	return s.db.WithContext(ctx).Model(&models.Memory{}).
		Where("id = ? AND embedding IS NULL", id).
		Update("embedding", &vec).Error
}

func canUseProvider(provider EmbeddingProvider) bool {
	return provider != nil && provider.Available() && provider.Dimensions() == EmbeddingDimensions
}

func memoryToModel(mem Memory) (models.Memory, error) {
	if mem.OwnerID == uuid.Nil {
		return models.Memory{}, errors.New("owner_id is required")
	}
	if mem.Scope != ScopeUser && mem.Scope != ScopeProject {
		return models.Memory{}, fmt.Errorf("invalid memory scope: %s", mem.Scope)
	}
	if mem.Scope == ScopeProject && mem.ProjectID == nil {
		return models.Memory{}, errors.New("project_id is required for project memory")
	}
	if strings.TrimSpace(mem.Title) == "" {
		return models.Memory{}, errors.New("title is required")
	}
	if strings.TrimSpace(mem.Content) == "" {
		return models.Memory{}, errors.New("content is required")
	}
	if mem.Source != SourceAuto && mem.Source != SourceConfirmed {
		return models.Memory{}, fmt.Errorf("invalid memory source: %s", mem.Source)
	}
	kind := normalizeKind(string(mem.Kind))
	meta := mem.Meta
	if meta == nil {
		meta = map[string]any{}
	}
	metaJSON, err := json.Marshal(meta)
	if err != nil {
		return models.Memory{}, fmt.Errorf("marshal memory meta: %w", err)
	}
	return models.Memory{
		ID:         mem.ID,
		Scope:      string(mem.Scope),
		OwnerID:    mem.OwnerID,
		ProjectID:  mem.ProjectID,
		Kind:       string(kind),
		Title:      strings.TrimSpace(mem.Title),
		Content:    strings.TrimSpace(mem.Content),
		Source:     string(mem.Source),
		Meta:       string(metaJSON),
		LastUsedAt: mem.LastUsedAt,
		UseCount:   mem.UseCount,
		CreatedAt:  mem.CreatedAt,
		UpdatedAt:  mem.UpdatedAt,
	}, nil
}

func modelToMemory(row models.Memory) Memory {
	var meta map[string]any
	_ = json.Unmarshal([]byte(row.Meta), &meta)
	return Memory{
		ID:         row.ID,
		Scope:      Scope(row.Scope),
		OwnerID:    row.OwnerID,
		ProjectID:  row.ProjectID,
		Kind:       Kind(row.Kind),
		Title:      row.Title,
		Content:    row.Content,
		Source:     Source(row.Source),
		Meta:       meta,
		LastUsedAt: row.LastUsedAt,
		UseCount:   row.UseCount,
		CreatedAt:  row.CreatedAt,
		UpdatedAt:  row.UpdatedAt,
	}
}

func modelsToMemories(rows []models.Memory) []Memory {
	out := make([]Memory, len(rows))
	for i := range rows {
		out[i] = modelToMemory(rows[i])
	}
	return out
}

func normalizeKind(raw string) Kind {
	switch Kind(strings.ToLower(strings.TrimSpace(raw))) {
	case KindPreference:
		return KindPreference
	case KindInsight:
		return KindInsight
	case KindCorrection:
		return KindCorrection
	case KindConclusion:
		return KindConclusion
	case KindNote:
		return KindNote
	default:
		return KindNote
	}
}

func sourcePriorityOrder(db *gorm.DB) string {
	if db != nil && db.Dialector.Name() == "postgres" {
		return "CASE WHEN source = 'confirmed' THEN 0 ELSE 1 END"
	}
	return "CASE WHEN source = 'confirmed' THEN 0 ELSE 1 END"
}

func firstVectorLen(vecs [][]float32) int {
	if len(vecs) == 0 {
		return 0
	}
	return len(vecs[0])
}

func cosineDistance(a, b []float32) float64 {
	if len(a) == 0 || len(a) != len(b) {
		return math.Inf(1)
	}
	var dot, aa, bb float64
	for i := range a {
		av := float64(a[i])
		bv := float64(b[i])
		dot += av * bv
		aa += av * av
		bb += bv * bv
	}
	if aa == 0 || bb == 0 {
		return math.Inf(1)
	}
	return 1 - dot/(math.Sqrt(aa)*math.Sqrt(bb))
}

func OwnerIDFromLegacyString(raw string) uuid.UUID {
	raw = strings.TrimSpace(raw)
	if id, err := uuid.Parse(raw); err == nil && id != uuid.Nil {
		return id
	}
	if raw == "" {
		raw = "global"
	}
	return uuid.NewSHA1(uuid.NameSpaceOID, []byte("code-scalpel:memory-owner:"+raw))
}

func OwnerIDFromLegacyStringWithPlatform(raw string, platformOwnerID uuid.UUID) (uuid.UUID, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || trimmed == "global" {
		if platformOwnerID == uuid.Nil {
			return uuid.Nil, errors.New("platform owner id is required for legacy global memory import")
		}
		return platformOwnerID, nil
	}
	return OwnerIDFromLegacyString(trimmed), nil
}

func metaImportKeyWhere(db *gorm.DB, key string) (string, []any) {
	if db != nil && db.Dialector.Name() == "postgres" {
		return "meta->>'import_key' = ?", []any{key}
	}
	return "meta LIKE ?", []any{"%\"import_key\":\"" + key + "\"%"}
}

func (s *Store) ImportLegacyGlobal(ctx context.Context, basePath string, platformOwnerID uuid.UUID) (ImportResult, error) {
	var result ImportResult
	root := filepath.Join(basePath, "global")
	users, err := os.ReadDir(root)
	if err != nil {
		if os.IsNotExist(err) {
			return result, nil
		}
		return result, fmt.Errorf("list legacy memory users: %w", err)
	}
	for _, userDir := range users {
		if !userDir.IsDir() {
			continue
		}
		userKey := userDir.Name()
		files, err := os.ReadDir(filepath.Join(root, userKey))
		if err != nil {
			return result, fmt.Errorf("list legacy memory files for %s: %w", userKey, err)
		}
		for _, file := range files {
			if file.IsDir() || !strings.HasSuffix(file.Name(), ".json") {
				continue
			}
			result.Files++
			imported, err := s.importLegacyFile(ctx, filepath.Join(root, userKey, file.Name()), userKey, file.Name(), platformOwnerID)
			if err != nil {
				return result, err
			}
			if imported {
				result.Imported++
			} else {
				result.Existing++
			}
		}
	}
	if result.Imported+result.Existing < result.Files {
		return result, fmt.Errorf("legacy memory import assertion failed: confirmed=%d files=%d", result.Imported+result.Existing, result.Files)
	}
	return result, nil
}

func (s *Store) importLegacyFile(ctx context.Context, path, userKey, fileName string, platformOwnerID uuid.UUID) (bool, error) {
	importKey := userKey + "/" + fileName
	where, args := metaImportKeyWhere(s.db, importKey)
	var count int64
	if err := s.db.WithContext(ctx).Model(&models.Memory{}).Where(where, args...).Count(&count).Error; err != nil {
		return false, fmt.Errorf("check legacy memory import key %s: %w", importKey, err)
	}
	if count > 0 {
		return false, nil
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return false, fmt.Errorf("read legacy memory %s: %w", path, err)
	}
	var legacy legacyGlobalMemory
	if err := json.Unmarshal(data, &legacy); err != nil {
		return false, fmt.Errorf("parse legacy memory %s: %w", path, err)
	}
	created := legacy.CreatedAt
	if created.IsZero() {
		created = time.Now().UTC()
	}
	lastUsed := legacy.LastUsed
	if lastUsed.IsZero() {
		lastUsed = created
	}
	ownerID, err := OwnerIDFromLegacyStringWithPlatform(userKey, platformOwnerID)
	if err != nil {
		return false, fmt.Errorf("resolve legacy memory owner %s: %w", importKey, err)
	}
	id := uuid.NewSHA1(uuid.NameSpaceOID, []byte("code-scalpel:legacy-memory:"+importKey))
	mem := Memory{
		ID:         id,
		Scope:      ScopeUser,
		OwnerID:    ownerID,
		Kind:       normalizeKind(legacy.Type),
		Title:      legacy.Title,
		Content:    legacy.Content,
		Source:     SourceConfirmed,
		LastUsedAt: lastUsed,
		UseCount:   legacy.UseCount,
		CreatedAt:  created,
		UpdatedAt:  created,
		Meta: map[string]any{
			"import_key":       importKey,
			"legacy_id":        legacy.ID,
			"legacy_user_id":   legacy.UserID,
			"legacy_user_dir":  userKey,
			"legacy_file_name": fileName,
			"legacy_type":      legacy.Type,
			"tags":             legacy.Tags,
		},
	}
	if mem.Title == "" {
		mem.Title = strings.TrimSuffix(fileName, ".json")
	}
	if mem.Content == "" {
		mem.Content = mem.Title
	}
	if _, err := s.Save(ctx, mem); err != nil {
		return false, fmt.Errorf("import legacy memory %s: %w", importKey, err)
	}
	where, args = metaImportKeyWhere(s.db, importKey)
	if err := s.db.WithContext(ctx).Model(&models.Memory{}).Where(where, args...).Count(&count).Error; err != nil {
		return false, fmt.Errorf("assert legacy memory import key %s: %w", importKey, err)
	}
	if count == 0 {
		return false, fmt.Errorf("legacy memory import assertion failed for %s", importKey)
	}
	return true, nil
}

type legacyGlobalMemory struct {
	ID        string    `json:"id"`
	Type      string    `json:"type"`
	UserID    string    `json:"user_id"`
	Title     string    `json:"title"`
	Content   string    `json:"content"`
	Tags      []string  `json:"tags"`
	CreatedAt time.Time `json:"created_at"`
	LastUsed  time.Time `json:"last_used"`
	UseCount  int       `json:"use_count"`
}
