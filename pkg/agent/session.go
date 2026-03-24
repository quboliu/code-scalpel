package agent

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// SessionStore manages agent session persistence.
type SessionStore struct {
	db *gorm.DB
}

// NewSessionStore creates a new session store.
func NewSessionStore(db *gorm.DB) *SessionStore {
	return &SessionStore{db: db}
}

// CreateSession inserts a new pending session.
func (s *SessionStore) CreateSession(projectID, userID uuid.UUID, taskType, strategy, inputJSON string) (*models.AgentSession, error) {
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
	return s.db.Model(&models.AgentSession{}).
		Where("id = ?", id).
		Update("status", models.AgentStatusRunning).Error
}

// SetSuccess transitions a session to success with a result.
func (s *SessionStore) SetSuccess(id uuid.UUID, result string, stepCount int) error {
	now := time.Now().UTC()
	return s.db.Model(&models.AgentSession{}).
		Where("id = ?", id).
		Updates(map[string]any{
			"status":       models.AgentStatusSuccess,
			"result":       result,
			"step_count":   stepCount,
			"completed_at": &now,
		}).Error
}

// SetFailed transitions a session to failed with an error message.
func (s *SessionStore) SetFailed(id uuid.UUID, errMsg string, stepCount int) error {
	now := time.Now().UTC()
	return s.db.Model(&models.AgentSession{}).
		Where("id = ?", id).
		Updates(map[string]any{
			"status":       models.AgentStatusFailed,
			"error_msg":    errMsg,
			"step_count":   stepCount,
			"completed_at": &now,
		}).Error
}

// SetCancelled transitions a session to cancelled.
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

// IsCancelled checks if a session has been cancelled.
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
func (s *SessionStore) ListSessions(projectID uuid.UUID, limit int) ([]models.AgentSession, error) {
	var sessions []models.AgentSession
	err := s.db.Where("project_id = ?", projectID).
		Order("created_at DESC").
		Limit(limit).
		Find(&sessions).Error
	return sessions, err
}

// CreateCardSession inserts a new session linked to a card deck.
func (s *SessionStore) CreateCardSession(projectID, userID uuid.UUID, deck *models.CardDeck, inputJSON string, sourceJobID *uuid.UUID, outputLanguage string) (*models.AgentSession, error) {
	session := models.AgentSession{
		ProjectID:      projectID,
		UserID:         userID,
		TaskType:       "card",
		Strategy:       deck.Slug,
		Input:          inputJSON,
		Status:         models.AgentStatusPending,
		CardDeckID:     &deck.ID,
		OutputFormat:   deck.OutputFormat,
		SourceJobID:    sourceJobID,
		OutputLanguage: outputLanguage,
	}
	if err := s.db.Create(&session).Error; err != nil {
		return nil, err
	}
	return &session, nil
}

// GetCardDeckBySlug loads a card deck from the database by slug.
func (s *SessionStore) GetCardDeckBySlug(slug string) (*models.CardDeck, error) {
	var deck models.CardDeck
	if err := s.db.Where("slug = ? AND status = ?", slug, models.CardDeckStatusActive).First(&deck).Error; err != nil {
		return nil, err
	}
	return &deck, nil
}

// ListCardDecks returns all active card decks.
func (s *SessionStore) ListCardDecks() ([]models.CardDeck, error) {
	var decks []models.CardDeck
	err := s.db.Where("status = ?", models.CardDeckStatusActive).
		Order("category ASC, slug ASC").
		Find(&decks).Error
	return decks, err
}

// marshalJSON is a helper to convert a value to a JSON string.
func marshalJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}
