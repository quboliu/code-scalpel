package models

import (
	"time"

	"github.com/google/uuid"
)

// AgentStatus represents the lifecycle status of an agent session.
type AgentStatus string

const (
	AgentStatusPending   AgentStatus = "pending"
	AgentStatusRunning   AgentStatus = "running"
	AgentStatusSuccess   AgentStatus = "success"
	AgentStatusFailed    AgentStatus = "failed"
	AgentStatusCancelled AgentStatus = "cancelled"
	AgentStatusRelayed   AgentStatus = "relayed" // Handed off to a continuation session
)

// AgentSession represents an agent analysis session for a project.
type AgentSession struct {
	ID          uuid.UUID   `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID   uuid.UUID   `gorm:"type:uuid;not null;index" json:"project_id"`
	Project     Project     `gorm:"foreignKey:ProjectID" json:"-"`
	UserID      uuid.UUID   `gorm:"type:uuid;not null;index" json:"user_id"`
	User        User        `gorm:"foreignKey:UserID" json:"-"`
	TaskType    string      `gorm:"not null;size:20" json:"task_type"`     // analyze, ask, card
	Strategy    string      `gorm:"size:50" json:"strategy,omitempty"`     // architecture_review, change_impact, onboarding, free, or card_deck slug
	Input       string      `gorm:"type:text" json:"input,omitempty"`      // JSON: user input
	Status      AgentStatus `gorm:"not null;size:20;default:'pending';index" json:"status"`
	Result      string      `gorm:"type:text" json:"result,omitempty"`     // JSON: final result
	ErrorMsg    string      `gorm:"type:text" json:"error_message,omitempty"`
	StepCount   int         `gorm:"default:0" json:"step_count"`

	// Aggregated metrics (populated on session completion)
	TotalDurationMs       int `gorm:"default:0" json:"total_duration_ms"`
	TotalToolCalls        int `gorm:"default:0" json:"total_tool_calls"`
	TotalToolErrors       int `gorm:"default:0" json:"total_tool_errors"`
	TotalPromptTokens     int `gorm:"default:0" json:"total_prompt_tokens"`
	TotalCompletionTokens int `gorm:"default:0" json:"total_completion_tokens"`

	// Session relay (cross-session continuation)
	ParentSessionID *uuid.UUID `gorm:"type:uuid;index" json:"parent_session_id,omitempty"`
	RelayChainID    *uuid.UUID `gorm:"type:uuid;index" json:"relay_chain_id,omitempty"` // Groups all sessions in a relay chain
	RelaySequence   int        `gorm:"default:0" json:"relay_sequence"`                  // Order within the chain (0 = first)
	ProgressSummary string     `gorm:"type:text" json:"progress_summary,omitempty"`      // Handoff summary from previous session

	// Card deck integration
	CardDeckID     *uuid.UUID          `gorm:"type:uuid;index" json:"card_deck_id,omitempty"`
	CardDeck       *CardDeck           `gorm:"foreignKey:CardDeckID" json:"-"`
	ArtifactID     *uuid.UUID          `gorm:"type:uuid" json:"artifact_id,omitempty"`
	Artifact       *GenerationArtifact `gorm:"foreignKey:ArtifactID" json:"-"`
	OutputFormat   string              `gorm:"size:32;not null;default:'markdown_report'" json:"output_format"`
	SourceJobID    *uuid.UUID          `gorm:"type:uuid" json:"source_job_id,omitempty"`
	OutputLanguage string              `gorm:"size:10" json:"output_language,omitempty"`

	CreatedAt   time.Time  `json:"created_at"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

// TableName returns the table name for AgentSession model.
func (AgentSession) TableName() string {
	return "agent_sessions"
}

// IsTerminal returns true if the session is in a terminal state.
func (s *AgentSession) IsTerminal() bool {
	return s.Status == AgentStatusSuccess || s.Status == AgentStatusFailed || s.Status == AgentStatusCancelled || s.Status == AgentStatusRelayed
}
