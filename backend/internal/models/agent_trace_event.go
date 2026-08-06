package models

import (
	"time"

	"github.com/google/uuid"
)

// AgentTraceEvent stores an auditable execution graph node for agent-backed
// workflows. It complements the legacy linear AgentStep table and lets product
// surfaces attach proposal/document/evidence context to each event.
type AgentTraceEvent struct {
	ID         uuid.UUID     `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	SessionID  *uuid.UUID    `gorm:"type:uuid;index" json:"session_id,omitempty"`
	Session    *AgentSession `gorm:"foreignKey:SessionID" json:"-"`
	UserID     uuid.UUID     `gorm:"type:uuid;not null;index" json:"user_id"`
	ProposalID *uuid.UUID    `gorm:"type:uuid;index" json:"proposal_id,omitempty"`
	DocumentID *uuid.UUID    `gorm:"type:uuid;index" json:"document_id,omitempty"`
	PlanID     *uuid.UUID    `gorm:"type:uuid;index" json:"plan_id,omitempty"`

	SequenceNo int    `gorm:"not null;index" json:"sequence_no"`
	EventType  string `gorm:"size:64;not null;index" json:"event_type"`
	Namespace  string `gorm:"size:64;not null;default:'doc';index" json:"namespace"`
	Name       string `gorm:"size:160;not null" json:"name"`
	Status     string `gorm:"size:32;not null;default:'success';index" json:"status"`
	ToolName   string `gorm:"size:160" json:"tool_name,omitempty"`

	InputJSON    string `gorm:"type:jsonb;not null;default:'{}'" json:"input_json"`
	OutputJSON   string `gorm:"type:jsonb;not null;default:'{}'" json:"output_json"`
	EvidenceRefs string `gorm:"type:jsonb;not null;default:'[]'" json:"evidence_refs"`
	MetadataJSON string `gorm:"type:jsonb;not null;default:'{}'" json:"metadata_json"`

	StartedAt   *time.Time `json:"started_at,omitempty"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
	DurationMs  int        `gorm:"default:0" json:"duration_ms"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

func (AgentTraceEvent) TableName() string { return "agent_trace_events" }

// AgentTraceEdge stores an execution graph edge between trace events.
type AgentTraceEdge struct {
	ID            uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	SessionID     *uuid.UUID `gorm:"type:uuid;index" json:"session_id,omitempty"`
	UserID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
	ProposalID    *uuid.UUID `gorm:"type:uuid;index" json:"proposal_id,omitempty"`
	SourceEventID uuid.UUID  `gorm:"type:uuid;not null;index" json:"source_event_id"`
	TargetEventID uuid.UUID  `gorm:"type:uuid;not null;index" json:"target_event_id"`
	EdgeType      string     `gorm:"size:64;not null;default:'control_flow';index" json:"edge_type"`
	MetadataJSON  string     `gorm:"type:jsonb;not null;default:'{}'" json:"metadata_json"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

func (AgentTraceEdge) TableName() string { return "agent_trace_edges" }
