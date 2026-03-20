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
)

// AgentSession represents an agent analysis session for a project.
type AgentSession struct {
	ID          uuid.UUID   `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ProjectID   uuid.UUID   `gorm:"type:uuid;not null;index" json:"project_id"`
	Project     Project     `gorm:"foreignKey:ProjectID" json:"-"`
	UserID      uuid.UUID   `gorm:"type:uuid;not null;index" json:"user_id"`
	User        User        `gorm:"foreignKey:UserID" json:"-"`
	TaskType    string      `gorm:"not null;size:20" json:"task_type"`     // analyze, ask
	Strategy    string      `gorm:"size:50" json:"strategy,omitempty"`     // architecture_review, change_impact, onboarding, free
	Input       string      `gorm:"type:text" json:"input,omitempty"`      // JSON: user input
	Status      AgentStatus `gorm:"not null;size:20;default:'pending';index" json:"status"`
	Result      string      `gorm:"type:text" json:"result,omitempty"`     // JSON: final result
	ErrorMsg    string      `gorm:"type:text" json:"error_message,omitempty"`
	StepCount   int         `gorm:"default:0" json:"step_count"`
	CreatedAt   time.Time   `json:"created_at"`
	CompletedAt *time.Time  `json:"completed_at,omitempty"`
	UpdatedAt   time.Time   `json:"updated_at"`
}

// TableName returns the table name for AgentSession model.
func (AgentSession) TableName() string {
	return "agent_sessions"
}

// IsTerminal returns true if the session is in a terminal state.
func (s *AgentSession) IsTerminal() bool {
	return s.Status == AgentStatusSuccess || s.Status == AgentStatusFailed || s.Status == AgentStatusCancelled
}
