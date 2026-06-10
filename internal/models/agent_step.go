package models

import (
	"time"

	"github.com/google/uuid"
)

// AgentStep represents a single execution step within an agent session.
type AgentStep struct {
	ID               uuid.UUID    `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	SessionID        uuid.UUID    `gorm:"type:uuid;not null;index" json:"session_id"`
	Session          AgentSession `gorm:"foreignKey:SessionID" json:"-"`
	StepNumber       int          `gorm:"not null" json:"step_number"`
	StepType         string       `gorm:"not null;size:20" json:"step_type"` // reason, act, observe, synthesize
	ToolName         string       `gorm:"size:100" json:"tool_name,omitempty"`
	ToolInput        string       `gorm:"type:text" json:"tool_input,omitempty"`  // JSON
	ToolOutput       string       `gorm:"type:text" json:"tool_output,omitempty"` // JSON
	Reasoning        string       `gorm:"type:text" json:"reasoning,omitempty"`
	DurationMs       int          `gorm:"default:0" json:"duration_ms"`
	PromptTokens     int          `gorm:"default:0" json:"prompt_tokens"`
	CompletionTokens int          `gorm:"default:0" json:"completion_tokens"`
	Status           string       `gorm:"not null;size:20;default:'pending'" json:"status"` // pending, running, success, failed
	CreatedAt        time.Time    `json:"created_at"`
}

// TableName returns the table name for AgentStep model.
func (AgentStep) TableName() string {
	return "agent_steps"
}
