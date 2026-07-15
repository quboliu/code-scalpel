package doccreation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

type DocCreationTraceSessionResponse struct {
	ID             string  `json:"id"`
	Status         string  `json:"status"`
	Strategy       string  `json:"strategy,omitempty"`
	SkillID        *string `json:"skill_id,omitempty"`
	OutputLanguage string  `json:"output_language,omitempty"`
	StepCount      int     `json:"step_count"`
	Result         string  `json:"result,omitempty"`
	ErrorMessage   string  `json:"error_message,omitempty"`
	CreatedAt      string  `json:"created_at"`
	CompletedAt    *string `json:"completed_at,omitempty"`
}

type DocCreationTraceStepResponse struct {
	StepNumber       int    `json:"step_number"`
	StepType         string `json:"step_type"`
	ToolName         string `json:"tool_name,omitempty"`
	ToolInput        string `json:"tool_input,omitempty"`
	ToolOutput       string `json:"tool_output,omitempty"`
	Reasoning        string `json:"reasoning,omitempty"`
	DurationMs       int    `json:"duration_ms"`
	Status           string `json:"status"`
	PromptTokens     int    `json:"prompt_tokens"`
	CompletionTokens int    `json:"completion_tokens"`
	CreatedAt        string `json:"created_at"`
}

type DocCreationTraceEventResponse struct {
	ID           string          `json:"id"`
	SessionID    *string         `json:"session_id,omitempty"`
	ProposalID   *string         `json:"proposal_id,omitempty"`
	DocumentID   *string         `json:"document_id,omitempty"`
	PlanID       *string         `json:"plan_id,omitempty"`
	SequenceNo   int             `json:"sequence_no"`
	EventType    string          `json:"event_type"`
	Namespace    string          `json:"namespace"`
	Name         string          `json:"name"`
	Status       string          `json:"status"`
	ToolName     string          `json:"tool_name,omitempty"`
	InputJSON    json.RawMessage `json:"input_json"`
	OutputJSON   json.RawMessage `json:"output_json"`
	EvidenceRefs json.RawMessage `json:"evidence_refs"`
	MetadataJSON json.RawMessage `json:"metadata_json"`
	StartedAt    *string         `json:"started_at,omitempty"`
	CompletedAt  *string         `json:"completed_at,omitempty"`
	DurationMs   int             `json:"duration_ms"`
	CreatedAt    string          `json:"created_at"`
}

type DocCreationTraceEdgeResponse struct {
	ID            string          `json:"id"`
	SessionID     *string         `json:"session_id,omitempty"`
	ProposalID    *string         `json:"proposal_id,omitempty"`
	SourceEventID string          `json:"source_event_id"`
	TargetEventID string          `json:"target_event_id"`
	EdgeType      string          `json:"edge_type"`
	MetadataJSON  json.RawMessage `json:"metadata_json"`
	CreatedAt     string          `json:"created_at"`
}

type ProposalTraceResponse struct {
	Proposal           DocumentChangeProposalResponse        `json:"proposal"`
	Session            *DocCreationTraceSessionResponse      `json:"session,omitempty"`
	Steps              []DocCreationTraceStepResponse        `json:"steps"`
	Events             []DocCreationTraceEventResponse       `json:"events"`
	Edges              []DocCreationTraceEdgeResponse        `json:"edges"`
	EvidenceRefs       json.RawMessage                       `json:"evidence_refs"`
	ResolvedReferences []paradigmreference.ResolvedReference `json:"resolved_references"`
}

func toTraceSessionResponse(s *models.AgentSession) *DocCreationTraceSessionResponse {
	if s == nil {
		return nil
	}
	return &DocCreationTraceSessionResponse{
		ID:             s.ID.String(),
		Status:         string(s.Status),
		Strategy:       s.Strategy,
		SkillID:        uuidString(s.SkillID),
		OutputLanguage: s.OutputLanguage,
		StepCount:      s.StepCount,
		Result:         s.Result,
		ErrorMessage:   s.ErrorMsg,
		CreatedAt:      formatTime(s.CreatedAt),
		CompletedAt:    timeString(s.CompletedAt),
	}
}

func toTraceStepResponse(s *models.AgentStep) DocCreationTraceStepResponse {
	if s == nil {
		return DocCreationTraceStepResponse{}
	}
	return DocCreationTraceStepResponse{
		StepNumber:       s.StepNumber,
		StepType:         s.StepType,
		ToolName:         s.ToolName,
		ToolInput:        s.ToolInput,
		ToolOutput:       s.ToolOutput,
		Reasoning:        s.Reasoning,
		DurationMs:       s.DurationMs,
		Status:           s.Status,
		PromptTokens:     s.PromptTokens,
		CompletionTokens: s.CompletionTokens,
		CreatedAt:        formatTime(s.CreatedAt),
	}
}

func toTraceEventResponse(e *models.AgentTraceEvent) DocCreationTraceEventResponse {
	if e == nil {
		return DocCreationTraceEventResponse{}
	}
	return DocCreationTraceEventResponse{
		ID:           e.ID.String(),
		SessionID:    uuidString(e.SessionID),
		ProposalID:   uuidString(e.ProposalID),
		DocumentID:   uuidString(e.DocumentID),
		PlanID:       uuidString(e.PlanID),
		SequenceNo:   e.SequenceNo,
		EventType:    e.EventType,
		Namespace:    e.Namespace,
		Name:         e.Name,
		Status:       e.Status,
		ToolName:     e.ToolName,
		InputJSON:    rawOrDefault(e.InputJSON, "{}"),
		OutputJSON:   rawOrDefault(e.OutputJSON, "{}"),
		EvidenceRefs: rawOrDefault(e.EvidenceRefs, "[]"),
		MetadataJSON: rawOrDefault(e.MetadataJSON, "{}"),
		StartedAt:    timeString(e.StartedAt),
		CompletedAt:  timeString(e.CompletedAt),
		DurationMs:   e.DurationMs,
		CreatedAt:    formatTime(e.CreatedAt),
	}
}

func toTraceEdgeResponse(e *models.AgentTraceEdge) DocCreationTraceEdgeResponse {
	if e == nil {
		return DocCreationTraceEdgeResponse{}
	}
	return DocCreationTraceEdgeResponse{
		ID:            e.ID.String(),
		SessionID:     uuidString(e.SessionID),
		ProposalID:    uuidString(e.ProposalID),
		SourceEventID: e.SourceEventID.String(),
		TargetEventID: e.TargetEventID.String(),
		EdgeType:      e.EdgeType,
		MetadataJSON:  rawOrDefault(e.MetadataJSON, "{}"),
		CreatedAt:     formatTime(e.CreatedAt),
	}
}
