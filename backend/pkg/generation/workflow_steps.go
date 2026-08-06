package generation

import (
	"strings"
	"time"
)

const (
	workflowStepRunning    = "running"
	workflowStepSuccess    = "success"
	workflowStepFailed     = "failed"
	workflowContextPlanKey = "workflow_steps"
)

type workflowStepState struct {
	Key         string         `json:"key"`
	Label       string         `json:"label"`
	Status      string         `json:"status"`
	StartedAt   time.Time      `json:"started_at"`
	CompletedAt *time.Time     `json:"completed_at,omitempty"`
	DurationMS  int64          `json:"duration_ms"`
	Error       string         `json:"error,omitempty"`
	Meta        map[string]any `json:"meta,omitempty"`
}

type workflowStepRecorder struct {
	steps  []workflowStepState
	active int
}

func newWorkflowStepRecorder() *workflowStepRecorder {
	return &workflowStepRecorder{
		steps:  make([]workflowStepState, 0, 4),
		active: -1,
	}
}

func (r *workflowStepRecorder) Start(key, label string, meta map[string]any) {
	now := time.Now().UTC()
	r.steps = append(r.steps, workflowStepState{
		Key:       strings.TrimSpace(key),
		Label:     strings.TrimSpace(label),
		Status:    workflowStepRunning,
		StartedAt: now,
		Meta:      clonePlanMap(meta),
	})
	r.active = len(r.steps) - 1
}

func (r *workflowStepRecorder) Complete(meta map[string]any) {
	if r.active < 0 || r.active >= len(r.steps) {
		return
	}
	now := time.Now().UTC()
	step := &r.steps[r.active]
	step.Status = workflowStepSuccess
	step.CompletedAt = &now
	step.DurationMS = now.Sub(step.StartedAt).Milliseconds()
	step.Meta = mergePlanMaps(step.Meta, meta)
	r.active = -1
}

func (r *workflowStepRecorder) Fail(err error, meta map[string]any) {
	if r.active < 0 || r.active >= len(r.steps) {
		return
	}
	now := time.Now().UTC()
	step := &r.steps[r.active]
	step.Status = workflowStepFailed
	step.CompletedAt = &now
	step.DurationMS = now.Sub(step.StartedAt).Milliseconds()
	step.Meta = mergePlanMaps(step.Meta, meta)
	if err != nil {
		step.Error = truncateString(strings.TrimSpace(err.Error()), 1000)
	}
	r.active = -1
}

func (r *workflowStepRecorder) Snapshot() []map[string]any {
	steps := make([]map[string]any, 0, len(r.steps))
	for _, step := range r.steps {
		entry := map[string]any{
			"key":         step.Key,
			"label":       step.Label,
			"status":      step.Status,
			"started_at":  step.StartedAt.UTC().Format(time.RFC3339Nano),
			"duration_ms": step.DurationMS,
		}
		if step.CompletedAt != nil {
			entry["completed_at"] = step.CompletedAt.UTC().Format(time.RFC3339Nano)
		}
		if step.Error != "" {
			entry["error"] = step.Error
		}
		if len(step.Meta) > 0 {
			entry["meta"] = clonePlanMap(step.Meta)
		}
		steps = append(steps, entry)
	}
	return steps
}

func (r *workflowStepRecorder) BuildContextPlan(base map[string]any) map[string]any {
	plan := clonePlanMap(base)
	plan[workflowContextPlanKey] = r.Snapshot()
	plan["workflow_step_count"] = len(r.steps)
	plan["workflow_last_status"] = r.lastStatus()
	return plan
}

func (r *workflowStepRecorder) PreviewCompletedContextPlan(base map[string]any, meta map[string]any) map[string]any {
	clone := &workflowStepRecorder{
		steps:  append([]workflowStepState(nil), r.steps...),
		active: r.active,
	}
	if clone.active >= 0 && clone.active < len(clone.steps) {
		now := time.Now().UTC()
		step := &clone.steps[clone.active]
		step.Status = workflowStepSuccess
		step.CompletedAt = &now
		step.DurationMS = now.Sub(step.StartedAt).Milliseconds()
		step.Meta = mergePlanMaps(step.Meta, meta)
		clone.active = -1
	}
	return clone.BuildContextPlan(base)
}

func (r *workflowStepRecorder) lastStatus() string {
	if len(r.steps) == 0 {
		return ""
	}
	return r.steps[len(r.steps)-1].Status
}

func clonePlanMap(input map[string]any) map[string]any {
	if len(input) == 0 {
		return map[string]any{}
	}
	clone := make(map[string]any, len(input))
	for key, value := range input {
		clone[key] = value
	}
	return clone
}

func mergePlanMaps(left, right map[string]any) map[string]any {
	if len(left) == 0 && len(right) == 0 {
		return map[string]any{}
	}
	merged := clonePlanMap(left)
	for key, value := range right {
		merged[key] = value
	}
	return merged
}
