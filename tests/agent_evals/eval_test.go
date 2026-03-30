package agent_evals

import (
	"path/filepath"
	"runtime"
	"testing"
)

func tasksDir() string {
	_, file, _, _ := runtime.Caller(0)
	return filepath.Join(filepath.Dir(file), "tasks")
}

func TestLoadTasks(t *testing.T) {
	tasks, err := LoadTasks(tasksDir())
	if err != nil {
		t.Fatalf("LoadTasks: %v", err)
	}

	if len(tasks) < 20 {
		t.Errorf("expected at least 20 tasks, got %d", len(tasks))
	}

	// Verify all tasks have required fields
	seen := make(map[string]bool)
	for _, task := range tasks {
		if task.ID == "" {
			t.Error("task has empty ID")
		}
		if seen[task.ID] {
			t.Errorf("duplicate task ID: %s", task.ID)
		}
		seen[task.ID] = true

		if task.Goal == "" && task.Category != "edge" {
			t.Errorf("task %s has empty goal", task.ID)
		}
		if len(task.Graders) == 0 {
			t.Errorf("task %s has no graders", task.ID)
		}

		// Verify grader weights sum to ~1.0
		var totalWeight float64
		for _, g := range task.Graders {
			totalWeight += g.Weight
		}
		if totalWeight < 0.9 || totalWeight > 1.1 {
			t.Errorf("task %s: grader weights sum to %.2f (expected ~1.0)", task.ID, totalWeight)
		}
	}

	t.Logf("loaded %d tasks across categories", len(tasks))
}

func TestGradeContains(t *testing.T) {
	output := AgentOutput{
		Status: "success",
		Result: "# Architecture Review\n\nThe project has 15 packages with clear separation of concerns.",
	}

	tests := []struct {
		name   string
		spec   GraderSpec
		expect bool
	}{
		{
			name:   "contains match",
			spec:   GraderSpec{Type: "contains", Target: "architecture", Field: "result", Weight: 1.0},
			expect: true,
		},
		{
			name:   "contains no match",
			spec:   GraderSpec{Type: "contains", Target: "security vulnerability", Field: "result", Weight: 1.0},
			expect: false,
		},
		{
			name:   "case insensitive",
			spec:   GraderSpec{Type: "contains", Target: "ARCHITECTURE", Field: "result", Weight: 1.0},
			expect: true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			detail := Grade(tt.spec, output)
			if detail.Passed != tt.expect {
				t.Errorf("expected passed=%v, got %v: %s", tt.expect, detail.Passed, detail.Message)
			}
		})
	}
}

func TestGradeStructure(t *testing.T) {
	output := AgentOutput{
		Status: "success",
		Result: "# Title\n\n## Section\n\n- item 1\n- item 2\n\n| col1 | col2 |\n| --- | --- |\n| a | b |",
	}

	tests := []struct {
		target string
		expect bool
	}{
		{"has_headers", true},
		{"has_lists", true},
		{"has_tables", true},
	}

	for _, tt := range tests {
		t.Run(tt.target, func(t *testing.T) {
			detail := Grade(GraderSpec{Type: "structure", Target: tt.target, Weight: 1.0}, output)
			if detail.Passed != tt.expect {
				t.Errorf("expected passed=%v, got %v: %s", tt.expect, detail.Passed, detail.Message)
			}
		})
	}
}

func TestGradeStepCount(t *testing.T) {
	output := AgentOutput{StepCount: 8}

	tests := []struct {
		name     string
		min, max float64
		passed   bool
	}{
		{"in range", 3, 15, true},
		{"below min", 10, 20, false},
		{"above max", 1, 5, false},
		{"no max", 3, 0, true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			detail := Grade(GraderSpec{Type: "step_count", MinValue: tt.min, MaxValue: tt.max, Weight: 1.0}, output)
			if detail.Passed != tt.passed {
				t.Errorf("expected passed=%v, got %v (score=%.2f): %s", tt.passed, detail.Passed, detail.Score, detail.Message)
			}
		})
	}
}

func TestGradeToolUsed(t *testing.T) {
	output := AgentOutput{
		Steps: []Step{
			{ToolName: "list_packages", Status: "success"},
			{ToolName: "get_callers", Status: "failed"},
			{ToolName: "search_entities", Status: "success"},
		},
	}

	tests := []struct {
		tool   string
		passed bool
	}{
		{"list_packages", true},
		{"search_entities", true},
		{"get_callers", false},          // Failed, so not counted
		{"detect_dead_code", false},      // Not used
	}

	for _, tt := range tests {
		t.Run(tt.tool, func(t *testing.T) {
			detail := Grade(GraderSpec{Type: "tool_used", Target: tt.tool, Weight: 1.0}, output)
			if detail.Passed != tt.passed {
				t.Errorf("expected passed=%v, got %v: %s", tt.passed, detail.Passed, detail.Message)
			}
		})
	}
}

func TestGradeAll(t *testing.T) {
	output := AgentOutput{
		Status:    "success",
		Result:    "# Report\n\n## Analysis\n\n- finding 1\n- finding 2",
		StepCount: 5,
		Steps: []Step{
			{ToolName: "list_packages", Status: "success"},
		},
	}

	specs := []GraderSpec{
		{Type: "status", Target: "success", Weight: 0.3},
		{Type: "no_error", Weight: 0.2},
		{Type: "structure", Target: "has_headers", Weight: 0.2},
		{Type: "tool_used", Target: "list_packages", Weight: 0.3},
	}

	score, passed, details := GradeAll(specs, output)
	if !passed {
		t.Errorf("expected passed=true, got false (score=%.2f)", score)
	}
	if score < 0.9 {
		t.Errorf("expected score >= 0.9, got %.2f", score)
	}
	if len(details) != 4 {
		t.Errorf("expected 4 details, got %d", len(details))
	}

	t.Logf("score=%.2f passed=%v details=%d", score, passed, len(details))
}

func TestComputeMetrics(t *testing.T) {
	trials := []TrialResult{
		{TaskID: "test", TrialNum: 1, Passed: true, Score: 0.9, StepCount: 5, DurationMs: 1000},
		{TaskID: "test", TrialNum: 2, Passed: true, Score: 0.85, StepCount: 6, DurationMs: 1200},
		{TaskID: "test", TrialNum: 3, Passed: false, Score: 0.4, StepCount: 10, DurationMs: 2000},
		{TaskID: "test", TrialNum: 4, Passed: true, Score: 0.95, StepCount: 4, DurationMs: 800},
		{TaskID: "test", TrialNum: 5, Passed: true, Score: 0.88, StepCount: 7, DurationMs: 1500},
	}

	m := ComputeMetrics("test", trials)

	if m.Trials != 5 {
		t.Errorf("expected 5 trials, got %d", m.Trials)
	}

	// 4 out of 5 passed → p = 0.8
	// pass@1 = 1 - (1-0.8)^1 = 0.8
	if m.PassAtK[1] < 0.79 || m.PassAtK[1] > 0.81 {
		t.Errorf("pass@1 = %.3f, expected ~0.8", m.PassAtK[1])
	}

	// pass^1 = 0.8^1 = 0.8
	if m.PassExpK[1] < 0.79 || m.PassExpK[1] > 0.81 {
		t.Errorf("pass^1 = %.3f, expected ~0.8", m.PassExpK[1])
	}

	// pass@5 = 1 - (0.2)^5 = ~0.99968
	if m.PassAtK[5] < 0.99 {
		t.Errorf("pass@5 = %.3f, expected > 0.99", m.PassAtK[5])
	}

	// pass^5 = 0.8^5 = ~0.32768
	if m.PassExpK[5] < 0.32 || m.PassExpK[5] > 0.34 {
		t.Errorf("pass^5 = %.3f, expected ~0.33", m.PassExpK[5])
	}

	t.Logf("metrics: avg_score=%.2f avg_steps=%.1f pass@1=%.2f pass^1=%.2f pass@5=%.3f pass^5=%.3f",
		m.AvgScore, m.AvgSteps, m.PassAtK[1], m.PassExpK[1], m.PassAtK[5], m.PassExpK[5])
}
