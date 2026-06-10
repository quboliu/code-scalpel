package models

import (
	"time"

	"github.com/google/uuid"
)

// AdvisorConversation represents a persistent top-level advisor conversation for a user.
type AdvisorConversation struct {
	ID            uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
	User          User       `gorm:"foreignKey:UserID" json:"-"`
	Title         string     `gorm:"type:text;default:''" json:"title"`
	LastMessageAt *time.Time `json:"last_message_at,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// TableName returns the table name for AdvisorConversation.
func (AdvisorConversation) TableName() string {
	return "advisor_conversations"
}

// AdvisorMessage represents a single message within an advisor conversation.
type AdvisorMessage struct {
	ID             uuid.UUID           `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ConversationID uuid.UUID           `gorm:"type:uuid;not null;index" json:"conversation_id"`
	Conversation   AdvisorConversation `gorm:"foreignKey:ConversationID;constraint:OnDelete:CASCADE" json:"-"`
	Role           string              `gorm:"not null;size:20" json:"role"` // user, assistant, system, tool
	Content        string              `gorm:"type:text;not null" json:"content"`
	Metadata       string              `gorm:"type:text;default:'{}'" json:"metadata"` // JSON: tool calls, session_id, etc.
	CreatedAt      time.Time           `json:"created_at"`
}

// TableName returns the table name for AdvisorMessage.
func (AdvisorMessage) TableName() string {
	return "advisor_messages"
}
