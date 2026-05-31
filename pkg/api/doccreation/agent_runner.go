package doccreation

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

const docCreationAgentSkillSlug = "doc_creation_agent"

// DocAgentRunner runs the document-facing agent that produces proposal preview
// markdown. Production uses the unified agent engine; tests can inject a fake.
type DocAgentRunner interface {
	RunDocCreation(ctx context.Context, req DocAgentRequest) (*DocAgentResult, error)
}

type DocAgentRequest struct {
	UserID           uuid.UUID
	Plan             *models.DocCreationPlan
	Document         *models.Document
	CurrentRevision  *models.DocumentRevision
	OperationType    string
	SourceProjectIDs []string
	Template         *templateVersionRecord
	DiagramSetIDs    []string
}

type DocAgentResult struct {
	SessionID       uuid.UUID
	PreviewMarkdown string
	Summary         string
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

	skill, err := r.engine.GetSkill(docCreationAgentSkillSlug)
	if err != nil {
		return nil, fmt.Errorf("load %s skill: %w", docCreationAgentSkillSlug, err)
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
		SessionID:       sessionID,
		PreviewMarkdown: preview,
		Summary:         strings.TrimSpace(session.Result),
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
				return nil, fmt.Errorf("doc creation agent was cancelled")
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

func docAgentInput(req DocAgentRequest) map[string]any {
	goal := ""
	outputLanguage := "zh"
	applyMode := models.DocumentApplyModeConfirm
	webPolicy := models.DocCreationWebPolicyOff
	operationIntent := "create"
	planJSON := "{}"
	planID := ""
	if req.Plan != nil {
		goal = req.Plan.Goal
		outputLanguage = normalizeOutputLanguage(req.Plan.OutputLanguage)
		applyMode = normalizeApplyMode(req.Plan.ApplyMode)
		webPolicy = normalizeWebPolicy(req.Plan.WebPolicy)
		operationIntent = normalizeOperationIntent(req.Plan.OperationIntent)
		planJSON = req.Plan.PlanJSON
		planID = req.Plan.ID.String()
	}

	document := map[string]any{}
	if req.Document != nil {
		document["title"] = req.Document.Title
		document["markdown"] = req.Document.Markdown
		if req.Document.ID != uuid.Nil {
			document["id"] = req.Document.ID.String()
		}
	}
	if req.CurrentRevision != nil {
		document["current_revision_id"] = req.CurrentRevision.ID.String()
	}

	input := map[string]any{
		"goal":               goal,
		"plan_id":            planID,
		"output_language":    outputLanguage,
		"apply_mode":         applyMode,
		"web_policy":         webPolicy,
		"operation_intent":   operationIntent,
		"operation_type":     req.OperationType,
		"plan_json":          rawJSONForAgentInput(planJSON),
		"source_project_ids": req.SourceProjectIDs,
		"diagram_set_ids":    req.DiagramSetIDs,
		"document":           document,
		"instructions": []string{
			"请输出完整 Markdown proposal preview。",
			"不要直接覆盖文档；系统会把你的输出保存为 document_change_proposal。",
			"事实性内容必须在正文中说明来源或限制。",
		},
	}

	if req.Template != nil {
		input["document_template"] = map[string]any{
			"id":            req.Template.ID.String(),
			"template_id":   req.Template.TemplateID.String(),
			"slug":          req.Template.TemplateSlug,
			"name":          req.Template.TemplateName,
			"version_no":    req.Template.VersionNo,
			"body_markdown": req.Template.BodyMarkdown,
		}
	}
	return input
}

func rawJSONForAgentInput(raw string) any {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return map[string]any{}
	}
	var decoded any
	if err := json.Unmarshal([]byte(raw), &decoded); err != nil {
		return raw
	}
	return decoded
}
