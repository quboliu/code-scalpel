package agent

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type cardStrategyOutputParams struct {
	SessionID uuid.UUID
	ProjectID string
	Strategy  *Strategy
	Skill     *models.Skill
	Vars      map[string]string
	History   []stepRecord
	StepNum   int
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

	if p.Skill != nil && p.Skill.Slug == projectProfileCardSkillSlug {
		e.markProjectProfileCardPhase(ctx, p.SessionID, models.SpaceProfilePhaseSynthesizing)
	}
	outputLanguage := p.Vars["output_language"]
	report, err := e.synthesizer.Synthesize(ctx, p.Strategy.Description, p.History, p.Strategy.Prompt, SynthesizeOptions{OutputLanguage: outputLanguage})
	if err != nil {
		slog.Error("agent: synthesis failed", "session_id", p.SessionID, "error", err)
		_ = e.store.SetFailed(p.SessionID, fmt.Sprintf("synthesis failed: %v", err), p.StepNum)
		e.events.emit(p.SessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
		return "failed"
	}

	if p.Skill != nil && p.Skill.Slug == projectProfileCardSkillSlug {
		report = sanitizeProjectProfileCardMarkdown(report)
		if err := validateProjectProfileCardMarkdown(report, outputLanguage); err != nil {
			retryPrompt := buildProjectProfileCardRetryPrompt(p.Strategy.Prompt, outputLanguage, err)
			report, err = e.synthesizer.Synthesize(ctx, p.Strategy.Description, p.History, retryPrompt, SynthesizeOptions{OutputLanguage: outputLanguage})
			if err != nil {
				slog.Error("agent: profile card synthesis retry failed", "session_id", p.SessionID, "error", err)
				_ = e.store.SetFailed(p.SessionID, fmt.Sprintf("profile-card synthesis retry failed: %v", err), p.StepNum)
				e.events.emit(p.SessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
				return "failed"
			}
			report = sanitizeProjectProfileCardMarkdown(report)
			if err := validateProjectProfileCardMarkdown(report, outputLanguage); err != nil {
				slog.Error("agent: profile card validation failed", "session_id", p.SessionID, "error", err)
				_ = e.store.SetFailed(p.SessionID, fmt.Sprintf("profile-card validation failed: %v", err), p.StepNum)
				e.events.emit(p.SessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
				return "failed"
			}
		}
		e.markProjectProfileCardPhase(ctx, p.SessionID, models.SpaceProfilePhasePersisting)
		persistBase := context.WithoutCancel(ctx)
		persistCtx, persistCancel := context.WithTimeout(persistBase, 15*time.Second)
		defer persistCancel()
		if err := e.persistProjectProfileCard(persistCtx, p.SessionID, p.ProjectID, report); err != nil {
			slog.Error("agent: failed to persist profile card", "session_id", p.SessionID, "error", err)
			_ = e.store.SetFailed(p.SessionID, fmt.Sprintf("profile-card persist failed: %v", err), p.StepNum)
			e.events.emit(p.SessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
			return "failed"
		}
	}

	if err := e.store.SetSuccess(p.SessionID, report, p.StepNum); err != nil {
		slog.Error("agent: failed to save success", "session_id", p.SessionID, "error", err)
	}
	e.events.emit(p.SessionID, Event{Type: "session_done", Data: SessionDoneData{Status: "success", Result: report}})
	return "success"
}
