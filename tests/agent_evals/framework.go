// Package agent_evals provides an evaluation framework for the Code Scalpel
// agent engine. It defines tasks, graders, and metrics for measuring agent
// quality and detecting regressions.
package agent_evals

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sort"
)

// EvalTask defines a single evaluation task with inputs and grading criteria.
type EvalTask struct {
	ID          string        `json:"id"`
	Name        string        `json:"name"`
	Category    string        `json:"category"`    // architecture, security, quality, freeform, edge
	Description string        `json:"description"`
	ProjectID   string        `json:"project_id"`  // Test project to analyze
	Goal        string        `json:"goal"`         // User goal / query
	Mode        string        `json:"mode"`         // strategy | freeform
	Strategy    string        `json:"strategy,omitempty"` // Strategy name if mode=strategy
	Graders     []GraderSpec  `json:"graders"`
}

// GraderSpec defines a grading criterion for an evaluation task.
type GraderSpec struct {
	Type       string  `json:"type"`       // "contains", "structure", "step_count", "tool_used", "no_error"
	Target     string  `json:"target,omitempty"`    // What to check (e.g., substring, tool name)
	Field      string  `json:"field,omitempty"`     // Which field to check (e.g., "result", "steps")
	MinValue   float64 `json:"min_value,omitempty"` // Minimum numeric value
	MaxValue   float64 `json:"max_value,omitempty"` // Maximum numeric value
	Weight     float64 `json:"weight"`              // Weight in final score (0-1)
}

// TrialResult holds the outcome of a single eval trial.
type TrialResult struct {
	TaskID     string         `json:"task_id"`
	TrialNum   int            `json:"trial_num"`
	Passed     bool           `json:"passed"`
	Score      float64        `json:"score"`       // 0.0 - 1.0
	Details    []GradeDetail  `json:"details"`
	StepCount  int            `json:"step_count"`
	DurationMs int            `json:"duration_ms"`
	Error      string         `json:"error,omitempty"`
}

// GradeDetail holds the result of a single grader.
type GradeDetail struct {
	Type    string  `json:"type"`
	Target  string  `json:"target,omitempty"`
	Passed  bool    `json:"passed"`
	Score   float64 `json:"score"`
	Weight  float64 `json:"weight"`
	Message string  `json:"message,omitempty"`
}

// EvalMetrics holds aggregated evaluation metrics.
type EvalMetrics struct {
	TaskID       string             `json:"task_id"`
	Trials       int                `json:"trials"`
	PassAtK      map[int]float64    `json:"pass_at_k"`  // pass@1, pass@3, pass@5
	PassExpK     map[int]float64    `json:"pass_exp_k"` // pass^1, pass^3, pass^5
	AvgScore     float64            `json:"avg_score"`
	AvgSteps     float64            `json:"avg_steps"`
	AvgDuration  float64            `json:"avg_duration_ms"`
}

// AgentOutput represents the output from an agent session for grading.
type AgentOutput struct {
	Status    string   `json:"status"`
	Result    string   `json:"result"`
	StepCount int      `json:"step_count"`
	Steps     []Step   `json:"steps"`
	ErrorMsg  string   `json:"error_message,omitempty"`
}

// Step is a simplified step record for evaluation.
type Step struct {
	StepNumber int    `json:"step_number"`
	StepType   string `json:"step_type"`
	ToolName   string `json:"tool_name,omitempty"`
	Status     string `json:"status"`
	Output     string `json:"output,omitempty"`
}

// LoadTasks loads all evaluation tasks from JSON files in a directory.
func LoadTasks(dir string) ([]EvalTask, error) {
	files, err := filepath.Glob(filepath.Join(dir, "*.json"))
	if err != nil {
		return nil, fmt.Errorf("glob tasks: %w", err)
	}

	var tasks []EvalTask
	for _, f := range files {
		data, err := os.ReadFile(f)
		if err != nil {
			return nil, fmt.Errorf("read %s: %w", f, err)
		}

		// Support both single task and array of tasks
		var single EvalTask
		if err := json.Unmarshal(data, &single); err == nil && single.ID != "" {
			tasks = append(tasks, single)
			continue
		}

		var multi []EvalTask
		if err := json.Unmarshal(data, &multi); err != nil {
			return nil, fmt.Errorf("parse %s: %w", f, err)
		}
		tasks = append(tasks, multi...)
	}

	sort.Slice(tasks, func(i, j int) bool { return tasks[i].ID < tasks[j].ID })
	return tasks, nil
}

// ComputeMetrics calculates pass@k, pass^k, and averages from trial results.
func ComputeMetrics(taskID string, trials []TrialResult) EvalMetrics {
	m := EvalMetrics{
		TaskID:   taskID,
		Trials:   len(trials),
		PassAtK:  make(map[int]float64),
		PassExpK: make(map[int]float64),
	}
	if len(trials) == 0 {
		return m
	}

	var totalScore, totalSteps, totalDuration float64
	passCount := 0

	for _, t := range trials {
		totalScore += t.Score
		totalSteps += float64(t.StepCount)
		totalDuration += float64(t.DurationMs)
		if t.Passed {
			passCount++
		}
	}

	n := float64(len(trials))
	m.AvgScore = totalScore / n
	m.AvgSteps = totalSteps / n
	m.AvgDuration = totalDuration / n

	// Compute pass@k and pass^k for k = 1, 3, 5
	p := float64(passCount) / n // probability of a single trial passing
	for _, k := range []int{1, 3, 5} {
		if k > len(trials) {
			continue
		}
		// pass@k: probability of at least 1 success in k trials
		// = 1 - (1-p)^k
		m.PassAtK[k] = 1.0 - math.Pow(1.0-p, float64(k))

		// pass^k: probability of all k trials succeeding
		// = p^k
		m.PassExpK[k] = math.Pow(p, float64(k))
	}

	return m
}
