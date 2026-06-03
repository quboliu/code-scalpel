package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/datatypes"
)

// Conversation is the unified, all-surface conversation root for the unified
// Agent Harness (ADR 0016 §一/二/五). It supersedes the surface-specific
// persistence (AdvisorConversation for Cody, front-end-only for Draw, none for
// Ask) with a single session source of truth.
//
// Session identity mirrors Claude Code: a Conversation is a session (UUID id);
// messages form a tree via Message.ParentID, with LeafID pointing at the
// current tip. The one product-specific axis beyond CC is the surface
// dimension — scope = {Surface, EntityID?, UserID} (Cody = "global" surface,
// no entity; draw = "draw" surface + diagram entity; etc.).
type Conversation struct {
	ID     uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID uuid.UUID `gorm:"type:uuid;not null;index" json:"user_id"`
	User   User      `gorm:"foreignKey:UserID" json:"-"`

	// Surface scope axis (ADR 0016 §五). Surface is the table surface ("global"
	// for Cody, "draw", "ask", "codeset", …); EntityID optionally pins the
	// conversation to a surface entity (e.g. a diagram for draw). Together with
	// UserID they form the conversation scope.
	Surface  string     `gorm:"type:text;not null;default:'';index:idx_conversations_scope" json:"surface"`
	EntityID *uuid.UUID `gorm:"type:uuid;index:idx_conversations_scope" json:"entity_id,omitempty"`

	Title string `gorm:"type:text;default:''" json:"title"`

	// LeafID is the current tip of the message tree (CC `leafUuid`). Updated on
	// every AppendMessage. Nil until the first message lands.
	LeafID *uuid.UUID `gorm:"type:uuid" json:"leaf_id,omitempty"`

	LastMessageAt *time.Time `json:"last_message_at,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// TableName returns the table name for Conversation.
func (Conversation) TableName() string {
	return "conversations"
}

// Message is a single full-fidelity message in a Conversation (ADR 0016 §二,
// CC-grade). Content holds the JSON of a []agent.ContentBlock — text /
// tool_use / tool_result blocks, preserving the tool_use↔tool_result pairing
// required by the Anthropic ordering constraint. Messages form a tree via
// ParentID (CC `parentUuid`); LoadHistory walks ParentID from the leaf back to
// the root.
//
// Note: Content is stored as raw JSON (datatypes.JSON) rather than a typed
// []agent.ContentBlock to avoid an import cycle — pkg/agent imports
// internal/models, so the inverse is forbidden. The ConversationStore in
// pkg/agent owns the []agent.ContentBlock ⇄ JSON marshalling.
type Message struct {
	ID             uuid.UUID    `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	ConversationID uuid.UUID    `gorm:"type:uuid;not null;index" json:"conversation_id"`
	Conversation   Conversation `gorm:"foreignKey:ConversationID;constraint:OnDelete:CASCADE" json:"-"`

	// ParentID links this message to its parent in the tree (CC `parentUuid`).
	// Nil for the first message in a conversation (the root).
	ParentID *uuid.UUID `gorm:"type:uuid;index" json:"parent_id,omitempty"`

	// Role is the message participant: user / assistant / system / tool.
	Role string `gorm:"not null;size:20" json:"role"`

	// Content is the JSON of a []agent.ContentBlock — the full structured
	// content blocks (text / tool_use / tool_result), preserving tool pairing.
	Content datatypes.JSON `gorm:"type:jsonb" json:"content"`

	// Sidechain / sub-agent attribution (CC `isSidechain` / `agentId`). A
	// sidechain message belongs to a spawned sub-agent rather than the main
	// conversation thread; AgentID identifies which sub-agent produced it.
	IsSidechain bool   `gorm:"not null;default:false" json:"is_sidechain"`
	AgentID     string `gorm:"type:text;default:''" json:"agent_id,omitempty"`

	CreatedAt time.Time `json:"created_at"`
}

// TableName returns the table name for Message.
func (Message) TableName() string {
	return "conversation_messages"
}
