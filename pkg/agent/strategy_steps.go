package agent

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type cardStrategyStepParams struct {
	SessionID uuid.UUID
	Skill     *models.Skill
	Strategy  *Strategy
	Vars      map[string]string
}

type cardStrategyStepResult struct {
	History   []stepRecord
	StepNum   int
	Completed bool
}

func (e *Engine) runCardStrategySteps(ctx context.Context, p cardStrategyStepParams) cardStrategyStepResult {
	var history []stepRecord
	stepNum := 0

	for _, planned := range p.Strategy.Steps {
		if ctx.Err() != nil {
			_ = e.store.SetFailed(p.SessionID, fmt.Sprintf("timed out after %d steps", stepNum), stepNum)
			e.events.emit(p.SessionID, Event{Type: "error", Data: SessionDoneData{Status: "failed", ErrorMsg: "execution timed out"}})
			return cardStrategyStepResult{History: history, StepNum: stepNum, Completed: false}
		}

		stepNum++
		if cancelled, _ := e.store.IsCancelled(p.SessionID); cancelled {
			_ = e.store.SetFailed(p.SessionID, "cancelled by user", stepNum-1)
			return cardStrategyStepResult{History: history, StepNum: stepNum - 1, Completed: false}
		}

		args := expandTemplateVars(planned.ArgsTemplate, p.Vars)
		record := e.executeToolStep(ctx, p.SessionID, stepNum, planned.ToolName, args, planned.Description)
		history = append(history, record)
		if p.Skill != nil && p.Skill.Slug == projectProfileCardSkillSlug {
			e.markProjectProfileCardPhase(ctx, p.SessionID, models.SpaceProfilePhaseTools)
		}
		if record.Status == "success" && record.Output != "" {
			p.Vars["step."+planned.ToolName] = record.Output
		}
	}

	return cardStrategyStepResult{History: history, StepNum: stepNum, Completed: true}
}
