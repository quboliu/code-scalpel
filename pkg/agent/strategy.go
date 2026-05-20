package agent

import (
	"encoding/json"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Strategy is the runtime form of a Skill running in strategy mode: a
// predefined multi-step analysis plan. It is derived from a models.Skill via
// SkillToStrategy — the builtin Go strategy registry was retired in task
// 202605200632-unify-skill-set, since the `skills` table is now the single
// source of truth.
type Strategy struct {
	Name        string
	Description string
	// Steps is an ordered list of tool calls to execute. The planner uses
	// these as guidance; it may add, skip or reorder steps based on
	// intermediate results.
	Steps []StrategyStep
	// Prompt is appended to the synthesizer system prompt.
	Prompt string
}

// StrategyStep is one planned tool invocation in a strategy.
type StrategyStep struct {
	ToolName    string `json:"tool_name"`
	Description string `json:"description"`
	// ArgsTemplate is a JSON template; {{project_id}} is replaced at runtime.
	ArgsTemplate string `json:"args_template"`
}

// SkillToStrategy converts a Skill model into a runtime Strategy.
func SkillToStrategy(skill *models.Skill) (*Strategy, error) {
	var steps []StrategyStep
	if err := json.Unmarshal([]byte(skill.Steps), &steps); err != nil {
		return nil, fmt.Errorf("parse skill steps: %w", err)
	}
	return &Strategy{
		Name:        skill.Slug,
		Description: skill.Description,
		Steps:       steps,
		Prompt:      skill.Prompt,
	}, nil
}

// ParseAllowedTools parses the allowed_tools JSON field from a Skill. An
// unparseable value falls back to ["*"] (all tools allowed).
func ParseAllowedTools(skill *models.Skill) []string {
	var tools []string
	if err := json.Unmarshal([]byte(skill.AllowedTools), &tools); err != nil {
		return []string{"*"}
	}
	return tools
}
