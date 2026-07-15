package doccreation

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

const docCreationAgentSkillSlug = "doc_creation_agent"
const docRangeEditorSkillSlug = "doc_range_editor"

// DocAgentRunner runs the document-facing agent that produces proposal preview
// markdown. Production uses the unified agent engine; tests can inject a fake.
type DocAgentRunner interface {
	RunDocCreation(ctx context.Context, req DocAgentRequest) (*DocAgentResult, error)
}

type DocAgentRequest struct {
	UserID                   uuid.UUID
	Plan                     *models.DocCreationPlan
	Document                 *models.Document
	CurrentRevision          *models.DocumentRevision
	OperationType            string
	SourceProjectIDs         []string
	Template                 *templateVersionRecord
	DiagramSetIDs            []string
	ParadigmReferenceContext paradigmreference.Result
}

type DocAgentResult struct {
	SessionID                uuid.UUID
	PreviewMarkdown          string
	Summary                  string
	ParadigmReferenceContext paradigmreference.Result
}

type EngineDocAgentRunner struct {
	engine       *agent.Engine
	waitTimeout  time.Duration
	pollInterval time.Duration
}

func NewEngineDocAgentRunner(engine *agent.Engine, waitTimeout time.Duration) *EngineDocAgentRunner {
	if waitTimeout <= 0 {
		waitTimeout = 90 * time.Second
	}
	return &EngineDocAgentRunner{
		engine:       engine,
		waitTimeout:  waitTimeout,
		pollInterval: 500 * time.Millisecond,
	}
}

func (r *EngineDocAgentRunner) RunDocCreation(ctx context.Context, req DocAgentRequest) (*DocAgentResult, error) {
	if r == nil || r.engine == nil {
		return nil, fmt.Errorf("doc creation agent runner is not configured")
	}
	if req.Plan == nil || req.Document == nil {
		return nil, ErrInvalidRequest
	}

	// replace_range 走专用"选区精修"skill（只产选区修订版，无"写报告"竞争指令）
	skillSlug := docCreationAgentSkillSlug
	if req.OperationType == models.DocumentProposalOpReplaceRange {
		skillSlug = docRangeEditorSkillSlug
	}
	skill, err := r.engine.GetSkill(skillSlug)
	if err != nil {
		return nil, fmt.Errorf("load %s skill: %w", skillSlug, err)
	}

	inputJSON := mustMarshalValue(docAgentInput(req), "{}")
	sessionID, err := r.engine.RunSkillGlobal(ctx, req.UserID, skill, inputJSON, map[string]string{
		"output_language": normalizeOutputLanguage(req.Plan.OutputLanguage),
	})
	if err != nil {
		return nil, fmt.Errorf("start doc creation agent: %w", err)
	}

	session, err := r.waitForSession(ctx, sessionID)
	if err != nil {
		return &DocAgentResult{SessionID: sessionID}, err
	}

	preview := strings.TrimSpace(session.Result)
	if preview == "" {
		return &DocAgentResult{SessionID: sessionID}, fmt.Errorf("doc creation agent returned empty result")
	}
	return &DocAgentResult{
		SessionID:                sessionID,
		PreviewMarkdown:          preview,
		Summary:                  strings.TrimSpace(session.Result),
		ParadigmReferenceContext: req.ParadigmReferenceContext,
	}, nil
}

func (r *EngineDocAgentRunner) waitForSession(ctx context.Context, sessionID uuid.UUID) (*agent.SessionResult, error) {
	waitCtx := ctx
	var cancel context.CancelFunc
	if r.waitTimeout > 0 {
		waitCtx, cancel = context.WithTimeout(ctx, r.waitTimeout)
		defer cancel()
	}

	ticker := time.NewTicker(r.pollInterval)
	defer ticker.Stop()

	for {
		session, err := r.engine.GetSession(sessionID)
		if err == nil {
			switch session.Status {
			case string(models.AgentStatusSuccess):
				return session, nil
			case string(models.AgentStatusFailed):
				return nil, fmt.Errorf("doc creation agent failed: %s", strings.TrimSpace(session.ErrorMsg))
			case string(models.AgentStatusCancelled):
				return nil, fmt.Errorf("doc creation agent was canceled")
			case string(models.AgentStatusRelayed):
				return nil, fmt.Errorf("doc creation agent relayed before producing a proposal")
			}
		}

		select {
		case <-waitCtx.Done():
			return nil, fmt.Errorf("doc creation agent wait timed out: %w", waitCtx.Err())
		case <-ticker.C:
		}
	}
}
