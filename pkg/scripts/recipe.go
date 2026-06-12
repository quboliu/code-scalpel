package scripts

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

type Action string

const (
	ActionRerunArtifactTrack Action = "rerun_artifact_track"
	ActionRefreshLexicon     Action = "refresh_lexicon"
	ActionRunSkill           Action = "run_skill"
	ActionWriteMemory        Action = "write_memory"
	ActionNotify             Action = "notify"
)

var allowedActions = map[Action]struct{}{
	ActionRerunArtifactTrack: {},
	ActionRefreshLexicon:     {},
	ActionRunSkill:           {},
	ActionWriteMemory:        {},
	ActionNotify:             {},
}

type Recipe struct {
	Steps []Step `json:"steps"`
}

type Step struct {
	Action Action          `json:"action"`
	Params json.RawMessage `json:"params,omitempty"`
}

func ValidateRecipeRaw(raw json.RawMessage) (Recipe, error) {
	if len(raw) == 0 {
		return Recipe{}, errors.New("recipe is required")
	}
	var recipe Recipe
	if err := json.Unmarshal(raw, &recipe); err != nil {
		return Recipe{}, fmt.Errorf("parse recipe: %w", err)
	}
	if len(recipe.Steps) == 0 {
		return Recipe{}, errors.New("recipe.steps must not be empty")
	}
	for i, step := range recipe.Steps {
		action := Action(strings.TrimSpace(string(step.Action)))
		if action == "" {
			return Recipe{}, fmt.Errorf("recipe.steps[%d].action is required", i)
		}
		if _, ok := allowedActions[action]; !ok {
			return Recipe{}, fmt.Errorf("recipe.steps[%d].action %q is not allowed", i, step.Action)
		}
		recipe.Steps[i].Action = action
		if len(step.Params) == 0 {
			recipe.Steps[i].Params = json.RawMessage(`{}`)
			continue
		}
		var obj map[string]any
		if err := json.Unmarshal(step.Params, &obj); err != nil {
			return Recipe{}, fmt.Errorf("recipe.steps[%d].params must be a JSON object: %w", i, err)
		}
	}
	return recipe, nil
}

func MarshalRecipe(recipe Recipe) (string, error) {
	raw, err := json.Marshal(recipe)
	if err != nil {
		return "", err
	}
	return string(raw), nil
}
