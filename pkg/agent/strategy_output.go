package agent

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type cardStrategyOutputParams struct {
	SessionID   uuid.UUID
	ProjectID   string
	Strategy    *Strategy
	ProfileCard profileCardStrategyLifecycle
	Vars        map[string]string
	History     []stepRecord
	StepNum     int
}

func (e *Engine) finalizeCardStrategyOutput(ctx context.Context, p cardStrategyOutputParams) string {
	outputFormat := models.SkillOutputReport
	if session, err := e.store.GetSession(p.SessionID); err == nil && session != nil {
		outputFormat = session.OutputFormat
	}

	if outputFormat == models.SkillOutputArtifact {
		if err := e.store.SetSuccess(p.SessionID, "", p.StepNum); err != nil {
			slog.Error("agent: failed to save success", "session_id", p.SessionID, "error", err)
		}
		e.events.emit(p.SessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success"}})
		return "success"
	}

	if ctx.Err() != nil {
		_ = e.store.SetFailed(p.SessionID, fmt.Sprintf("timed out before synthesis after %d steps", p.StepNum), p.StepNum)
		e.events.emit(p.SessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
		return "failed"
	}

	p.ProfileCard.markSynthesizingPhase(ctx, p.SessionID)
	outputLanguage := p.Vars["output_language"]
	report, err := e.synthesizer.Synthesize(ctx, p.Strategy.Description, p.History, p.Strategy.Prompt, SynthesizeOptions{OutputLanguage: outputLanguage})
	if err != nil {
		slog.Error("agent: synthesis failed", "session_id", p.SessionID, "error", err)
		_ = e.store.SetFailed(p.SessionID, fmt.Sprintf("synthesis failed: %v", err), p.StepNum)
		e.events.emit(p.SessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
		return "failed"
	}

	var ok bool
	report, ok = p.ProfileCard.finalizeReport(ctx, profileCardStrategyReportParams{
		SessionID:      p.SessionID,
		ProjectID:      p.ProjectID,
		Strategy:       p.Strategy,
		History:        p.History,
		StepNum:        p.StepNum,
		Report:         report,
		OutputLanguage: outputLanguage,
	})
	if !ok {
		return "failed"
	}

	if err := e.store.SetSuccess(p.SessionID, report, p.StepNum); err != nil {
		slog.Error("agent: failed to save success", "session_id", p.SessionID, "error", err)
	}
	e.events.emit(p.SessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
	return "success"
}
