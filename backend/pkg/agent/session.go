package agent

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

// ErrSessionTransition means a competing transition already won, or the session
// no longer exists. Callers must not announce an uncommitted terminal result.
var ErrSessionTransition = errors.New("agent session transition rejected")

func requireSessionTransition(result *gorm.DB) error {
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrSessionTransition
	}
	return nil
}

// SessionStore manages agent session persistence.
type SessionStore struct {
	db *gorm.DB
}

// NewSessionStore creates a new session store.
func NewSessionStore(db *gorm.DB) *SessionStore {
	return &SessionStore{db: db}
}

// DB exposes the underlying *gorm.DB for owner-scoped lookups outside session
// persistence (e.g. the composer `@` reference resolver, ADR 0015 §四 / §A.5).
// May be nil when the store was constructed without a DB (tests).
func (s *SessionStore) DB() *gorm.DB {
	return s.db
}

// CreateSession inserts a new pending session.
func (s *SessionStore) CreateSession(projectID *uuid.UUID, userID uuid.UUID, taskType, strategy, inputJSON string) (*models.AgentSession, error) {
	session := models.AgentSession{
		ProjectID: projectID,
		UserID:    userID,
		TaskType:  taskType,
		Strategy:  strategy,
		Input:     inputJSON,
		Status:    models.AgentStatusPending,
	}
	if err := s.db.Create(&session).Error; err != nil {
		return nil, err
	}
	return &session, nil
}

// SetRunning transitions a session to running.
func (s *SessionStore) SetRunning(id uuid.UUID) error {
	return requireSessionTransition(s.db.Model(&models.AgentSession{}).
		Where("id = ? AND status = ?", id, models.AgentStatusPending).
		Update("status", models.AgentStatusRunning))
}

// SetSuccess transitions a session to success with a result and aggregates step metrics.
func (s *SessionStore) SetSuccess(id uuid.UUID, result string, stepCount int) error {
	now := time.Now().UTC()
	agg := s.aggregateStepMetrics(id)
	return requireSessionTransition(s.db.Model(&models.AgentSession{}).
		Where("id = ? AND status IN ?", id, []models.AgentStatus{models.AgentStatusPending, models.AgentStatusRunning}).
		Updates(map[string]any{
			"status":                  models.AgentStatusSuccess,
			"result":                  result,
			"step_count":              stepCount,
			"completed_at":            &now,
			"total_duration_ms":       agg.totalDurationMs,
			"total_tool_calls":        agg.totalToolCalls,
			"total_tool_errors":       agg.totalToolErrors,
			"total_prompt_tokens":     agg.totalPromptTokens,
			"total_completion_tokens": agg.totalCompletionTokens,
		}))
}

// SetFailed transitions a session to failed with an error message and aggregates step metrics.
func (s *SessionStore) SetFailed(id uuid.UUID, errMsg string, stepCount int) error {
	now := time.Now().UTC()
	agg := s.aggregateStepMetrics(id)
	return requireSessionTransition(s.db.Model(&models.AgentSession{}).
		Where("id = ? AND status IN ?", id, []models.AgentStatus{models.AgentStatusPending, models.AgentStatusRunning}).
		Updates(map[string]any{
			"status":                  models.AgentStatusFailed,
			"error_msg":               errMsg,
			"step_count":              stepCount,
			"completed_at":            &now,
			"total_duration_ms":       agg.totalDurationMs,
			"total_tool_calls":        agg.totalToolCalls,
			"total_tool_errors":       agg.totalToolErrors,
			"total_prompt_tokens":     agg.totalPromptTokens,
			"total_completion_tokens": agg.totalCompletionTokens,
		}))
}

// UpdateTokenMetrics adds LLM-level token usage to the session.
// This supplements the step-level aggregation with actual LLM call token counts
// tracked by the TokenTracker during native tool_use loops.
func (s *SessionStore) UpdateTokenMetrics(id uuid.UUID, promptTokens, completionTokens int) error {
	// Use MAX(col, val) via CASE for SQLite compatibility (SQLite lacks GREATEST)
	return s.db.Model(&models.AgentSession{}).
		Where("id = ?", id).
		Updates(map[string]any{
			"total_prompt_tokens":     gorm.Expr("CASE WHEN total_prompt_tokens > ? THEN total_prompt_tokens ELSE ? END", promptTokens, promptTokens),
			"total_completion_tokens": gorm.Expr("CASE WHEN total_completion_tokens > ? THEN total_completion_tokens ELSE ? END", completionTokens, completionTokens),
		}).Error
}

// SetCancelled transitions a session to canceled.
func (s *SessionStore) SetCancelled(id uuid.UUID) error {
	now := time.Now().UTC()
	return s.db.Model(&models.AgentSession{}).
		Where("id = ? AND status IN ?", id, []string{string(models.AgentStatusPending), string(models.AgentStatusRunning)}).
		Updates(map[string]any{
			"status":       models.AgentStatusCancelled,
			"completed_at": &now,
		}).Error
}

// GetSession retrieves a session by ID.
func (s *SessionStore) GetSession(id uuid.UUID) (*models.AgentSession, error) {
	var session models.AgentSession
	if err := s.db.First(&session, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &session, nil
}

// IsCancelled checks if a session has been canceled.
func (s *SessionStore) IsCancelled(id uuid.UUID) (bool, error) {
	var session models.AgentSession
	if err := s.db.Select("status").First(&session, "id = ?", id).Error; err != nil {
		return false, err
	}
	return session.Status == models.AgentStatusCancelled, nil
}

// RecordStep inserts a completed step.
func (s *SessionStore) RecordStep(sessionID uuid.UUID, step models.AgentStep) error {
	step.SessionID = sessionID
	return s.db.Create(&step).Error
}

// GetSteps returns all steps for a session ordered by step number.
func (s *SessionStore) GetSteps(sessionID uuid.UUID) ([]models.AgentStep, error) {
	var steps []models.AgentStep
	err := s.db.Where("session_id = ?", sessionID).Order("step_number ASC").Find(&steps).Error
	return steps, err
}

// ListSessions returns recent sessions for a project.
// ListActiveSessions returns all pending/running sessions for a user across all projects.
func (s *SessionStore) ListActiveSessions(userID uuid.UUID) ([]models.AgentSession, error) {
	var sessions []models.AgentSession
	err := s.db.Where("user_id = ? AND status IN ?", userID,
		[]string{string(models.AgentStatusPending), string(models.AgentStatusRunning)}).
		Order("created_at DESC").
		Find(&sessions).Error
	return sessions, err
}

// ListSessionsByUser returns recent sessions for a user (global, no project filter).
func (s *SessionStore) ListSessionsByUser(userID uuid.UUID, limit int) ([]models.AgentSession, error) {
	var sessions []models.AgentSession
	err := s.db.Where("user_id = ?", userID).
		Order("created_at DESC").
		Limit(limit).
		Find(&sessions).Error
	return sessions, err
}

func (s *SessionStore) ListSessions(projectID uuid.UUID, limit int) ([]models.AgentSession, error) {
	var sessions []models.AgentSession
	err := s.db.Where("project_id = ?", projectID).
		Order("created_at DESC").
		Limit(limit).
		Find(&sessions).Error
	return sessions, err
}

// ListSessionsByProjectAndUser returns recent sessions for a project owned by a user.
func (s *SessionStore) ListSessionsByProjectAndUser(projectID, userID uuid.UUID, limit int) ([]models.AgentSession, error) {
	var sessions []models.AgentSession
	err := s.db.Where("project_id = ? AND user_id = ?", projectID, userID).
		Order("created_at DESC").
		Limit(limit).
		Find(&sessions).Error
	return sessions, err
}

// CreateCardSession inserts a new session linked to a card deck.
func (s *SessionStore) CreateCardSession(projectID *uuid.UUID, userID uuid.UUID, deck *models.Skill, inputJSON string, sourceJobID *uuid.UUID, outputLanguage string) (*models.AgentSession, error) {
	session := models.AgentSession{
		ProjectID:      projectID,
		UserID:         userID,
		TaskType:       "card",
		Strategy:       deck.Slug,
		Input:          inputJSON,
		Status:         models.AgentStatusPending,
		SkillID:        &deck.ID,
		OutputFormat:   deck.OutputFormat,
		SourceJobID:    sourceJobID,
		OutputLanguage: outputLanguage,
	}
	if err := s.db.Create(&session).Error; err != nil {
		return nil, err
	}
	return &session, nil
}

// GetSkillBySlug loads a card deck from the database by slug.
func (s *SessionStore) GetSkillBySlug(slug string) (*models.Skill, error) {
	var deck models.Skill
	if err := s.db.Where("slug = ? AND status = ?", slug, models.SkillStatusActive).First(&deck).Error; err != nil {
		return nil, err
	}
	return &deck, nil
}

// ListSkills returns all active card decks.
func (s *SessionStore) ListSkills() ([]models.Skill, error) {
	var decks []models.Skill
	err := s.db.Where("status = ?", models.SkillStatusActive).
		Order("category ASC, slug ASC").
		Find(&decks).Error
	return decks, err
}

// SkillFilter holds optional filters for ListSkillsFiltered.
// 零值（所有字段空 / Nil）等价于无过滤，返回与 ListSkills 一致。
type SkillFilter struct {
	TargetType string    // 非空：过滤 target_type（codeset / document / draw）
	Engine     string    // 非空：过滤 config->>'engine'（draw 引擎 skill / 命令）
	UserID     uuid.UUID // 非 Nil：scope 限定 visibility=system OR owner_id=UserID
}

// ListSkillsFiltered returns active skills matching the given filter.
// 用于 / 命令的上下文过滤（ADR 0015 §七 / 03 §A.4）：按 target_type、可选 engine、
// 可见性（system + 调用者自有）筛出本表面可用的领域命令。
func (s *SessionStore) ListSkillsFiltered(f SkillFilter) ([]models.Skill, error) {
	query := s.db.Where("status = ?", models.SkillStatusActive)

	if tt := strings.TrimSpace(f.TargetType); tt != "" {
		query = query.Where("target_type = ?", tt)
	}
	if eng := strings.TrimSpace(f.Engine); eng != "" {
		query = query.Where("config->>'engine' = ?", strings.ToLower(eng))
	}
	if f.UserID != uuid.Nil {
		query = query.Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.SkillVisibilityPublic}).Visible(f.UserID).Gorm())
	}

	var decks []models.Skill
	err := query.Order("category ASC, slug ASC").Find(&decks).Error
	return decks, err
}

// --- Card Deck CRUD ---

// CreateSkill inserts a new card deck.
func (s *SessionStore) CreateSkill(deck *models.Skill) error {
	if deck.Slug == "" {
		deck.Slug = generateSlug(deck.Name)
	}
	return s.db.Create(deck).Error
}

// GetSkillByID loads a card deck by ID.
func (s *SessionStore) GetSkillByID(id uuid.UUID) (*models.Skill, error) {
	var deck models.Skill
	if err := s.db.First(&deck, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &deck, nil
}

// UpdateSkill updates a card deck by ID. Only the owner may edit; platform/
// system decks (owner_id = NULL) are immutable. Authorization goes through
// assets.CanMutate so the rule lives in one place (fixes prior IDOR where any
// authenticated user could edit another user's private skill).
func (s *SessionStore) UpdateSkill(id uuid.UUID, actor uuid.UUID, updates map[string]any) error {
	var deck models.Skill
	if err := s.db.First(&deck, "id = ?", id).Error; err != nil {
		return err
	}
	if !assets.CanMutate(actor, deck.OwnerID) {
		if s.isPlatformOwned(deck.OwnerID) {
			return fmt.Errorf("cannot edit system card deck; copy it first")
		}
		return fmt.Errorf("not authorized to edit this card deck")
	}
	return s.db.Model(&deck).Updates(updates).Error
}

// DeleteSkill archives a card deck. Only the owner may delete; platform/system
// decks (owner_id = NULL) are immutable. Same assets.CanMutate gate as UpdateSkill.
func (s *SessionStore) DeleteSkill(id uuid.UUID, actor uuid.UUID) error {
	var deck models.Skill
	if err := s.db.First(&deck, "id = ?", id).Error; err != nil {
		return err
	}
	if !assets.CanMutate(actor, deck.OwnerID) {
		if s.isPlatformOwned(deck.OwnerID) {
			return fmt.Errorf("cannot delete system card deck")
		}
		return fmt.Errorf("not authorized to delete this card deck")
	}
	return s.db.Model(&deck).Update("status", models.SkillStatusArchived).Error
}

// isPlatformOwned reports whether owner is the platform system account — the
// ADR 0019 S1 replacement for the retired "owner_id IS NULL = builtin" semantic.
// On platform lookup failure it returns false (the caller then yields the generic
// "not authorized" message, never a false "system deck" claim).
func (s *SessionStore) isPlatformOwned(owner uuid.UUID) bool {
	platformID, err := assetcore.PlatformOwnerID(s.db)
	if err != nil {
		return false
	}
	return owner == platformID
}

// CopySkill creates a deep copy of a card deck with custom category and private visibility.
// projectID, when non-nil, binds the copy to a code project (codeset) so it shows
// up as an editable, project-scoped skill.
func (s *SessionStore) CopySkill(id uuid.UUID, newName string, newSlug string, ownerID uuid.UUID, projectID *uuid.UUID) (*models.Skill, error) {
	var source models.Skill
	if err := s.db.First(&source, "id = ?", id).Error; err != nil {
		return nil, err
	}
	// When binding to a project, reject ids that do not point at an existing
	// (non-soft-deleted) project — GORM auto-applies `deleted_at IS NULL`.
	if projectID != nil {
		var cnt int64
		if err := s.db.Model(&models.Project{}).Where("id = ?", *projectID).Count(&cnt).Error; err != nil {
			return nil, err
		}
		if cnt == 0 {
			return nil, fmt.Errorf("project not found: %s", projectID.String())
		}
	}
	if newSlug == "" {
		newSlug = generateSlug(newName)
	}
	config := source.Config
	if !json.Valid([]byte(config)) {
		config = "{}"
	}
	namespace := source.Namespace
	if namespace == "" {
		namespace = models.SkillNamespaceCode
	}
	targetType := source.TargetType
	if targetType == "" {
		targetType = models.SkillTargetCodeset
	}
	copy := models.Skill{
		Slug:                newSlug,
		Name:                newName,
		Description:         source.Description,
		Namespace:           namespace,
		Category:            models.SkillCategoryCustom,
		TargetType:          targetType,
		ExecutionMode:       source.ExecutionMode,
		AllowedTools:        source.AllowedTools,
		Steps:               source.Steps,
		Prompt:              source.Prompt,
		Config:              config,
		OutputFormat:        source.OutputFormat,
		DiagramSetID:        source.DiagramSetID,
		DiagramSetVersionID: source.DiagramSetVersionID,
		ModelProvider:       source.ModelProvider,
		ModelName:           source.ModelName,
		Visibility:          models.SkillVisibilityPrivate,
		OwnerID:             ownerID,
		ForkedFromID:        &source.ID,
		ProjectID:           projectID,
		Status:              models.SkillStatusActive,
		Icon:                source.Icon,
		Color:               source.Color,
	}
	if err := s.db.Create(&copy).Error; err != nil {
		return nil, err
	}
	return &copy, nil
}

// generateSlug creates a URL-friendly slug from a name with a random suffix.
func generateSlug(name string) string {
	slug := strings.ToLower(strings.TrimSpace(name))
	slug = strings.ReplaceAll(slug, " ", "-")
	// Keep only ASCII alphanumeric and hyphens
	var b strings.Builder
	for _, r := range slug {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '-' {
			b.WriteRune(r)
		}
	}
	slug = strings.Trim(b.String(), "-")
	if slug == "" {
		slug = "deck"
	}
	// Append random suffix for uniqueness
	suffix := make([]byte, 3)
	_, _ = rand.Read(suffix)
	return slug + "-" + hex.EncodeToString(suffix)
}

// stepAggregation holds aggregated metrics from agent steps.
type stepAggregation struct {
	totalDurationMs       int
	totalToolCalls        int
	totalToolErrors       int
	totalPromptTokens     int
	totalCompletionTokens int
}

// aggregateStepMetrics sums up metrics from all steps in a session.
func (s *SessionStore) aggregateStepMetrics(sessionID uuid.UUID) stepAggregation {
	var agg stepAggregation
	var steps []models.AgentStep
	if err := s.db.Where("session_id = ? AND step_type = ?", sessionID, "act").Find(&steps).Error; err != nil {
		return agg
	}
	for i := range steps {
		step := steps[i]
		agg.totalDurationMs += step.DurationMs
		agg.totalToolCalls++
		if step.Status == "failed" {
			agg.totalToolErrors++
		}
		agg.totalPromptTokens += step.PromptTokens
		agg.totalCompletionTokens += step.CompletionTokens
	}
	return agg
}

// CreateRelaySession creates a continuation session linked to a parent.
func (s *SessionStore) CreateRelaySession(
	projectID *uuid.UUID, userID uuid.UUID,
	taskType, strategy, inputJSON string,
	parentSessionID, relayChainID *uuid.UUID,
	relaySequence int,
	progressSummary string,
) (*models.AgentSession, error) {
	session := models.AgentSession{
		ProjectID:       projectID,
		UserID:          userID,
		TaskType:        taskType,
		Strategy:        strategy,
		Input:           inputJSON,
		Status:          models.AgentStatusPending,
		ParentSessionID: parentSessionID,
		RelayChainID:    relayChainID,
		RelaySequence:   relaySequence,
		ProgressSummary: progressSummary,
	}
	if err := s.db.Create(&session).Error; err != nil {
		return nil, err
	}
	return &session, nil
}

// SetRelayed marks a session as relayed and records the continuation info.
func (s *SessionStore) SetRelayed(id uuid.UUID, nextSessionID uuid.UUID, summary string) error {
	now := time.Now().UTC()
	agg := s.aggregateStepMetrics(id)
	return s.db.Model(&models.AgentSession{}).
		Where("id = ?", id).
		Updates(map[string]any{
			"status":                  models.AgentStatusRelayed,
			"progress_summary":        summary,
			"completed_at":            &now,
			"total_duration_ms":       agg.totalDurationMs,
			"total_tool_calls":        agg.totalToolCalls,
			"total_tool_errors":       agg.totalToolErrors,
			"total_prompt_tokens":     agg.totalPromptTokens,
			"total_completion_tokens": agg.totalCompletionTokens,
		}).Error
}

// GetRelayChain returns all sessions in a relay chain, ordered by sequence.
func (s *SessionStore) GetRelayChain(chainID uuid.UUID) ([]models.AgentSession, error) {
	var sessions []models.AgentSession
	err := s.db.Where("relay_chain_id = ? OR id = ?", chainID, chainID).
		Order("relay_sequence ASC").
		Find(&sessions).Error
	return sessions, err
}

// marshalJSON is a helper to convert a value to a JSON string.
func marshalJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}
