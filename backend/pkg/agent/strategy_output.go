package agent

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type cardStrategyOutputParams struct {
	SessionID uuid.UUID
	ProjectID string
	Strategy  *Strategy
	Vars      map[string]string
	History   []stepRecord
	StepNum   int
}

func (e *Engine) finalizeCardStrategyOutput(ctx context.Context, p cardStrategyOutputParams) string {
	if stopSessionIfNeeded(ctx, e.store, e.events, p.SessionID, p.StepNum) {
		return emitStoredTerminal(e.store, e.events, p.SessionID)
	}
	outputFormat := models.SkillOutputReport
	if session, err := e.store.GetSession(p.SessionID); err == nil && session != nil {
		outputFormat = session.OutputFormat
	}

	if outputFormat == models.SkillOutputArtifact {
		return finishSession(e.store, e.events, p.SessionID, models.AgentStatusSuccess, "", p.StepNum)
	}

	outputLanguage := p.Vars["output_language"]
	report, err := e.synthesizer.Synthesize(ctx, p.Strategy.Description, p.History, p.Strategy.Prompt, SynthesizeOptions{OutputLanguage: outputLanguage})
	if stopSessionIfNeeded(ctx, e.store, e.events, p.SessionID, p.StepNum) {
		return emitStoredTerminal(e.store, e.events, p.SessionID)
	}
	if err != nil {
		slog.Error("agent: synthesis failed", "session_id", p.SessionID, "error", err)
		return finishSession(e.store, e.events, p.SessionID, models.AgentStatusFailed, fmt.Sprintf("synthesis failed: %v", err), p.StepNum)
	}

	return finishSession(e.store, e.events, p.SessionID, models.AgentStatusSuccess, report, p.StepNum)
}
