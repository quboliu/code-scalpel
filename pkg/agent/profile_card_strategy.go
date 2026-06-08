package agent

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type profileCardStrategyLifecycle struct {
	engine *Engine
	skill  *models.Skill
}

type profileCardStrategyReportParams struct {
	SessionID      uuid.UUID
	ProjectID      string
	Strategy       *Strategy
	History        []stepRecord
	StepNum        int
	Report         string
	OutputLanguage string
}

func newProfileCardStrategyLifecycle(engine *Engine, skill *models.Skill) profileCardStrategyLifecycle {
	return profileCardStrategyLifecycle{engine: engine, skill: skill}
}

func (l profileCardStrategyLifecycle) enabled() bool {
	return l.engine != nil && l.skill != nil && l.skill.Slug == projectProfileCardSkillSlug
}

func (l profileCardStrategyLifecycle) markFailedIfNeeded(sessionID uuid.UUID, projectID string, finalStatus string) {
	if !l.enabled() || finalStatus == "success" {
		return
	}
	markCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := l.engine.markProjectProfileCardFailed(markCtx, sessionID, projectID); err != nil {
		slog.Error("agent: failed to mark profile card failed", "session_id", sessionID, "error", err)
	}
}

func (l profileCardStrategyLifecycle) markPhase(ctx context.Context, sessionID uuid.UUID, phase string) {
	if !l.enabled() {
		return
	}
	l.engine.markProjectProfileCardPhase(ctx, sessionID, phase)
}

func (l profileCardStrategyLifecycle) markToolsPhase(ctx context.Context, sessionID uuid.UUID) {
	l.markPhase(ctx, sessionID, models.SpaceProfilePhaseTools)
}

func (l profileCardStrategyLifecycle) markSynthesizingPhase(ctx context.Context, sessionID uuid.UUID) {
	l.markPhase(ctx, sessionID, models.SpaceProfilePhaseSynthesizing)
}

func (l profileCardStrategyLifecycle) markPersistingPhase(ctx context.Context, sessionID uuid.UUID) {
	l.markPhase(ctx, sessionID, models.SpaceProfilePhasePersisting)
}

func (l profileCardStrategyLifecycle) finalizeReport(ctx context.Context, p profileCardStrategyReportParams) (string, bool) {
	if !l.enabled() {
		return p.Report, true
	}

	report := sanitizeProjectProfileCardMarkdown(p.Report)
	if err := validateProjectProfileCardMarkdown(report, p.OutputLanguage); err != nil {
		retryPrompt := buildProjectProfileCardRetryPrompt(p.Strategy.Prompt, p.OutputLanguage, err)
		var retryErr error
		report, retryErr = l.engine.synthesizer.Synthesize(ctx, p.Strategy.Description, p.History, retryPrompt, SynthesizeOptions{OutputLanguage: p.OutputLanguage})
		if retryErr != nil {
			slog.Error("agent: profile card synthesis retry failed", "session_id", p.SessionID, "error", retryErr)
			_ = l.engine.store.SetFailed(p.SessionID, fmt.Sprintf("profile-card synthesis retry failed: %v", retryErr), p.StepNum)
			l.engine.events.emit(p.SessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: retryErr.Error()}})
			return "", false
		}
		report = sanitizeProjectProfileCardMarkdown(report)
		if err := validateProjectProfileCardMarkdown(report, p.OutputLanguage); err != nil {
			slog.Error("agent: profile card validation failed", "session_id", p.SessionID, "error", err)
			_ = l.engine.store.SetFailed(p.SessionID, fmt.Sprintf("profile-card validation failed: %v", err), p.StepNum)
			l.engine.events.emit(p.SessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
			return "", false
		}
	}

	l.markPersistingPhase(ctx, p.SessionID)
	persistBase := context.WithoutCancel(ctx)
	persistCtx, persistCancel := context.WithTimeout(persistBase, 15*time.Second)
	defer persistCancel()
	if err := l.engine.persistProjectProfileCard(persistCtx, p.SessionID, p.ProjectID, report); err != nil {
		slog.Error("agent: failed to persist profile card", "session_id", p.SessionID, "error", err)
		_ = l.engine.store.SetFailed(p.SessionID, fmt.Sprintf("profile-card persist failed: %v", err), p.StepNum)
		l.engine.events.emit(p.SessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: err.Error()}})
		return "", false
	}
	return report, true
}
