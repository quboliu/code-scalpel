package doccreation

import (
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// GetProposalTrace returns an owned proposal plus the linked agent session,
// legacy ordered steps, and the normalized execution graph. Old sessions that
// only have agent_steps are exposed as synthetic trace events/edges so callers
// can render one graph shape for both historical and new runs.
func (s *Service) GetProposalTrace(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, *models.AgentSession, []models.AgentStep, []models.AgentTraceEvent, []models.AgentTraceEdge, error) {
	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return nil, nil, nil, nil, nil, err
	}

	var session *models.AgentSession
	if proposal.SessionID != nil {
		var found models.AgentSession
		err = s.db.Where("id = ? AND user_id = ?", *proposal.SessionID, userID).First(&found).Error
		if err != nil {
			if !errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, nil, nil, nil, nil, err
			}
		} else {
			session = &found
		}
	}

	var steps []models.AgentStep
	if session != nil {
		if err := s.db.Where("session_id = ?", session.ID).Order("step_number ASC").Find(&steps).Error; err != nil {
			return nil, nil, nil, nil, nil, err
		}
	}

	events, edges, err := s.traceGraphForProposal(userID, proposal, session, steps)
	if err != nil {
		return nil, nil, nil, nil, nil, err
	}
	return proposal, session, steps, events, edges, nil
}

func (s *Service) traceGraphForProposal(userID uuid.UUID, proposal *models.DocumentChangeProposal, session *models.AgentSession, steps []models.AgentStep) ([]models.AgentTraceEvent, []models.AgentTraceEdge, error) {
	var events []models.AgentTraceEvent
	eventQuery := s.db.Where("user_id = ? AND proposal_id = ?", userID, proposal.ID)
	if session != nil {
		eventQuery = s.db.Where("user_id = ? AND (proposal_id = ? OR session_id = ?)", userID, proposal.ID, session.ID)
	}
	if err := eventQuery.Order("sequence_no ASC, created_at ASC").Find(&events).Error; err != nil {
		return nil, nil, err
	}
	if len(events) > 0 {
		var edges []models.AgentTraceEdge
		edgeQuery := s.db.Where("user_id = ? AND proposal_id = ?", userID, proposal.ID)
		if session != nil {
			edgeQuery = s.db.Where("user_id = ? AND (proposal_id = ? OR session_id = ?)", userID, proposal.ID, session.ID)
		}
		if err := edgeQuery.Order("created_at ASC").Find(&edges).Error; err != nil {
			return nil, nil, err
		}
		return events, edges, nil
	}
	syntheticEvents := synthesizeTraceGraph(userID, proposal, session, steps)
	return syntheticEvents, synthesizeTraceEdges(userID, proposal, session, syntheticEvents), nil
}

func (s *Service) persistTraceGraphForProposalWithDB(tx *gorm.DB, userID uuid.UUID, proposal *models.DocumentChangeProposal) error {
	if proposal == nil {
		return nil
	}
	var count int64
	if err := tx.Model(&models.AgentTraceEvent{}).Where("proposal_id = ?", proposal.ID).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	var session *models.AgentSession
	var steps []models.AgentStep
	if proposal.SessionID != nil {
		var found models.AgentSession
		err := tx.Where("id = ? AND user_id = ?", *proposal.SessionID, userID).First(&found).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		if err == nil {
			session = &found
			if err := tx.Where("session_id = ?", found.ID).Order("step_number ASC").Find(&steps).Error; err != nil {
				return err
			}
		}
	}
	events := synthesizeTraceGraph(userID, proposal, session, steps)
	edges := synthesizeTraceEdges(userID, proposal, session, events)
	for i := range events {
		if err := tx.Create(&events[i]).Error; err != nil {
			return err
		}
	}
	for i := range edges {
		if err := tx.Create(&edges[i]).Error; err != nil {
			return err
		}
	}
	return nil
}

func synthesizeTraceGraph(userID uuid.UUID, proposal *models.DocumentChangeProposal, session *models.AgentSession, steps []models.AgentStep) []models.AgentTraceEvent {
	sessionID := proposal.SessionID
	if session != nil {
		sessionID = &session.ID
	}
	createdAt := proposal.CreatedAt
	if createdAt.IsZero() {
		createdAt = time.Now().UTC()
	}
	events := []models.AgentTraceEvent{{
		ID:           uuid.New(),
		SessionID:    sessionID,
		UserID:       userID,
		ProposalID:   &proposal.ID,
		DocumentID:   &proposal.DocumentID,
		PlanID:       proposal.PlanID,
		SequenceNo:   1,
		EventType:    "proposal_created",
		Namespace:    "doc",
		Name:         "document_change_proposal",
		Status:       normalizeTraceStatus(proposal.Status, "success"),
		InputJSON:    "{}",
		OutputJSON:   marshalTraceJSON(map[string]any{"operation_type": proposal.OperationType, "summary": proposal.Summary}),
		EvidenceRefs: traceJSONOrDefault(proposal.EvidenceRefs, "[]"),
		MetadataJSON: marshalTraceJSON(map[string]any{"synthetic": true, "source": "document_change_proposals"}),
		CreatedAt:    createdAt,
	}}

	for i := range steps {
		step := steps[i]
		stepCreatedAt := step.CreatedAt
		if stepCreatedAt.IsZero() {
			stepCreatedAt = createdAt
		}
		event := models.AgentTraceEvent{
			ID:           uuid.New(),
			SessionID:    sessionID,
			UserID:       userID,
			ProposalID:   &proposal.ID,
			DocumentID:   &proposal.DocumentID,
			PlanID:       proposal.PlanID,
			SequenceNo:   i + 2,
			EventType:    eventTypeForTraceStep(step),
			Namespace:    namespaceForTraceStep(step),
			Name:         traceStepName(step),
			Status:       normalizeTraceStatus(step.Status, "success"),
			ToolName:     step.ToolName,
			InputJSON:    traceJSONOrWrapped(step.ToolInput, "tool_input"),
			OutputJSON:   traceStepOutputJSON(step),
			EvidenceRefs: "[]",
			MetadataJSON: marshalTraceJSON(map[string]any{
				"synthetic":     true,
				"source":        "agent_steps",
				"step_number":   step.StepNumber,
				"step_type":     step.StepType,
				"prompt_tokens": step.PromptTokens,
				"output_tokens": step.CompletionTokens,
			}),
			DurationMs: step.DurationMs,
			CreatedAt:  stepCreatedAt,
		}
		if !stepCreatedAt.IsZero() {
			startedAt := stepCreatedAt
			completedAt := stepCreatedAt.Add(time.Duration(step.DurationMs) * time.Millisecond)
			event.StartedAt = &startedAt
			if step.DurationMs > 0 {
				event.CompletedAt = &completedAt
			}
		}
		events = append(events, event)
	}
	return events
}

func synthesizeTraceEdges(userID uuid.UUID, proposal *models.DocumentChangeProposal, session *models.AgentSession, events []models.AgentTraceEvent) []models.AgentTraceEdge {
	if len(events) < 2 {
		return []models.AgentTraceEdge{}
	}
	sessionID := proposal.SessionID
	if session != nil {
		sessionID = &session.ID
	}
	edges := make([]models.AgentTraceEdge, 0, len(events)-1)
	for i := 1; i < len(events); i++ {
		edges = append(edges, models.AgentTraceEdge{
			ID:            uuid.New(),
			SessionID:     sessionID,
			UserID:        userID,
			ProposalID:    &proposal.ID,
			SourceEventID: events[i-1].ID,
			TargetEventID: events[i].ID,
			EdgeType:      "control_flow",
			MetadataJSON:  marshalTraceJSON(map[string]any{"synthetic": true}),
			CreatedAt:     events[i].CreatedAt,
		})
	}
	return edges
}

func eventTypeForTraceStep(step models.AgentStep) string {
	if strings.TrimSpace(step.ToolName) != "" {
		return "tool_called"
	}
	stepType := strings.TrimSpace(step.StepType)
	if stepType == "" {
		return "agent_step"
	}
	return "agent_" + stepType
}

func namespaceForTraceStep(step models.AgentStep) string {
	value := strings.ToLower(step.ToolName + " " + step.StepType)
	for _, marker := range []string{"draw", "diagram", "mermaid", "plantuml", "graphviz", "d2"} {
		if strings.Contains(value, marker) {
			return "draw"
		}
	}
	for _, marker := range []string{"web", "search", "snapshot", "http", "url"} {
		if strings.Contains(value, marker) {
			return "web"
		}
	}
	for _, marker := range []string{"dlp", "redact", "sanitize", "privacy"} {
		if strings.Contains(value, marker) {
			return "dlp"
		}
	}
	return "doc"
}

func traceStepName(step models.AgentStep) string {
	if strings.TrimSpace(step.ToolName) != "" {
		return strings.TrimSpace(step.ToolName)
	}
	if strings.TrimSpace(step.StepType) != "" {
		return strings.TrimSpace(step.StepType)
	}
	return "agent_step"
}

func traceStepOutputJSON(step models.AgentStep) string {
	payload := map[string]any{}
	if strings.TrimSpace(step.ToolOutput) != "" {
		payload["tool_output"] = step.ToolOutput
	}
	if strings.TrimSpace(step.Reasoning) != "" {
		payload["reasoning"] = step.Reasoning
	}
	if len(payload) == 0 {
		return "{}"
	}
	return marshalTraceJSON(payload)
}

func normalizeTraceStatus(status, fallback string) string {
	status = strings.TrimSpace(status)
	if status == "" {
		return fallback
	}
	return status
}

func traceJSONOrDefault(value, fallback string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return fallback
	}
	if json.Valid([]byte(value)) {
		return value
	}
	return fallback
}

func traceJSONOrWrapped(value, key string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "{}"
	}
	if json.Valid([]byte(value)) {
		return value
	}
	return marshalTraceJSON(map[string]any{key: value})
}

func marshalTraceJSON(value any) string {
	out, err := json.Marshal(value)
	if err != nil {
		return "{}"
	}
	return string(out)
}
