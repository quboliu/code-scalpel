package doccreation

import (
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestGetProposalTraceReturnsOwnedSessionSteps(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")
	sessionID := uuid.New()
	skillID := uuid.New()
	session := models.AgentSession{
		ID:             sessionID,
		UserID:         fixture.UserID,
		TaskType:       "card",
		Strategy:       docCreationAgentSkillSlug,
		Input:          "{}",
		Status:         models.AgentStatusSuccess,
		Result:         "# Agent result",
		StepCount:      2,
		SkillID:        &skillID,
		OutputFormat:   models.SkillOutputReport,
		OutputLanguage: "zh",
	}
	step1 := models.AgentStep{
		ID:         uuid.New(),
		SessionID:  sessionID,
		StepNumber: 1,
		StepType:   "reason",
		Reasoning:  "读取计划",
		Status:     "success",
	}
	step2 := models.AgentStep{
		ID:         uuid.New(),
		SessionID:  sessionID,
		StepNumber: 2,
		StepType:   "act",
		ToolName:   "doc_write",
		ToolOutput: "proposal ready",
		Status:     "success",
	}
	for _, record := range []any{&session, &step2, &step1} {
		if err := db.Create(record).Error; err != nil {
			t.Fatalf("create trace fixture %T: %v", record, err)
		}
	}
	if err := db.Model(&models.DocumentChangeProposal{}).
		Where("id = ?", fixture.ProposalID).
		Update("session_id", sessionID).Error; err != nil {
		t.Fatalf("attach session_id: %v", err)
	}

	proposal, gotSession, steps, events, edges, err := svc.GetProposalTrace(fixture.UserID, fixture.ProposalID)
	if err != nil {
		t.Fatalf("GetProposalTrace: %v", err)
	}
	if proposal.ID != fixture.ProposalID {
		t.Fatalf("proposal id = %s, want %s", proposal.ID, fixture.ProposalID)
	}
	if gotSession == nil || gotSession.ID != sessionID {
		t.Fatalf("session = %v, want %s", gotSession, sessionID)
	}
	if len(steps) != 2 {
		t.Fatalf("steps len = %d, want 2", len(steps))
	}
	if steps[0].StepNumber != 1 || steps[1].StepNumber != 2 {
		t.Fatalf("steps order = [%d %d], want [1 2]", steps[0].StepNumber, steps[1].StepNumber)
	}
	if len(events) != 3 {
		t.Fatalf("events len = %d, want 3", len(events))
	}
	if events[0].EventType != "proposal_created" || events[0].Namespace != "doc" {
		t.Fatalf("root event = %+v, want proposal_created/doc", events[0])
	}
	if events[1].EventType != "agent_reason" || events[2].EventType != "tool_called" {
		t.Fatalf("step event types = [%s %s], want [agent_reason tool_called]", events[1].EventType, events[2].EventType)
	}
	if len(edges) != 2 {
		t.Fatalf("edges len = %d, want 2", len(edges))
	}
	if edges[0].SourceEventID != events[0].ID || edges[0].TargetEventID != events[1].ID {
		t.Fatalf("first edge = %+v, want root -> first step", edges[0])
	}
}

func TestGetProposalTraceWithoutSessionReturnsEmptySteps(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")

	_, session, steps, events, edges, err := svc.GetProposalTrace(fixture.UserID, fixture.ProposalID)
	if err != nil {
		t.Fatalf("GetProposalTrace: %v", err)
	}
	if session != nil {
		t.Fatalf("session = %v, want nil", session)
	}
	if len(steps) != 0 {
		t.Fatalf("steps len = %d, want 0", len(steps))
	}
	if len(events) != 1 || events[0].EventType != "proposal_created" {
		t.Fatalf("events = %+v, want one proposal_created event", events)
	}
	if len(edges) != 0 {
		t.Fatalf("edges len = %d, want 0", len(edges))
	}
}

func TestGetProposalTraceReturnsPersistedGraphEvents(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	fixture := seedDocCreationProposalFixture(t, db, "# 原文档", "{}", "# Preview")
	eventID := uuid.New()
	event := models.AgentTraceEvent{
		ID:           eventID,
		UserID:       fixture.UserID,
		ProposalID:   &fixture.ProposalID,
		DocumentID:   &fixture.DocumentID,
		SequenceNo:   7,
		EventType:    "proposal_created",
		Namespace:    "doc",
		Name:         "persisted_event",
		Status:       "success",
		InputJSON:    "{}",
		OutputJSON:   "{}",
		EvidenceRefs: "[]",
		MetadataJSON: `{"synthetic":false}`,
	}
	if err := db.Create(&event).Error; err != nil {
		t.Fatalf("create trace event: %v", err)
	}

	_, _, _, events, edges, err := svc.GetProposalTrace(fixture.UserID, fixture.ProposalID)
	if err != nil {
		t.Fatalf("GetProposalTrace: %v", err)
	}
	if len(events) != 1 || events[0].ID != eventID || events[0].Name != "persisted_event" {
		t.Fatalf("events = %+v, want persisted event %s", events, eventID)
	}
	if len(edges) != 0 {
		t.Fatalf("edges len = %d, want 0", len(edges))
	}
}
