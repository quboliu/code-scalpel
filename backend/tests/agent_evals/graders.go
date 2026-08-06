package agent_evals

import (
	"fmt"
	"strings"
)

// Grade evaluates an agent output against a grading specification.
func Grade(spec GraderSpec, output AgentOutput) GradeDetail {
	detail := GradeDetail{
		Type:   spec.Type,
		Target: spec.Target,
		Weight: spec.Weight,
	}

	switch spec.Type {
	case "contains":
		detail = gradeContains(spec, output)
	case "not_contains":
		detail = gradeNotContains(spec, output)
	case "structure":
		detail = gradeStructure(spec, output)
	case "step_count":
		detail = gradeStepCount(spec, output)
	case "tool_used":
		detail = gradeToolUsed(spec, output)
	case "no_error":
		detail = gradeNoError(spec, output)
	case "status":
		detail = gradeStatus(spec, output)
	case "has_steps":
		detail = gradeHasSteps(spec, output)
	default:
		detail.Message = fmt.Sprintf("unknown grader type: %s", spec.Type)
	}

	detail.Weight = spec.Weight
	return detail
}

// GradeAll evaluates all graders and computes a weighted score.
func GradeAll(specs []GraderSpec, output AgentOutput) (float64, bool, []GradeDetail) {
	details := make([]GradeDetail, len(specs))
	var totalWeight, weightedScore float64

	for i, spec := range specs {
		details[i] = Grade(spec, output)
		totalWeight += spec.Weight
		weightedScore += details[i].Score * spec.Weight
	}

	score := 0.0
	if totalWeight > 0 {
		score = weightedScore / totalWeight
	}

	// Passed if score >= 0.6
	passed := score >= 0.6

	return score, passed, details
}

// --- Individual graders ---

func gradeContains(spec GraderSpec, output AgentOutput) GradeDetail {
	field := getField(spec.Field, output)
	found := strings.Contains(strings.ToLower(field), strings.ToLower(spec.Target))
	d := GradeDetail{Type: spec.Type, Target: spec.Target}
	if found {
		d.Passed = true
		d.Score = 1.0
	} else {
		d.Message = fmt.Sprintf("field %q does not contain %q", spec.Field, spec.Target)
	}
	return d
}

func gradeNotContains(spec GraderSpec, output AgentOutput) GradeDetail {
	field := getField(spec.Field, output)
	found := strings.Contains(strings.ToLower(field), strings.ToLower(spec.Target))
	d := GradeDetail{Type: spec.Type, Target: spec.Target}
	if !found {
		d.Passed = true
		d.Score = 1.0
	} else {
		d.Message = fmt.Sprintf("field %q should not contain %q", spec.Field, spec.Target)
	}
	return d
}

func gradeStructure(spec GraderSpec, output AgentOutput) GradeDetail {
	d := GradeDetail{Type: spec.Type, Target: spec.Target}
	result := output.Result

	// Check for markdown structure elements
	switch spec.Target {
	case "has_headers":
		if strings.Contains(result, "##") || strings.Contains(result, "# ") {
			d.Passed = true
			d.Score = 1.0
		} else {
			d.Message = "report has no markdown headers"
		}
	case "has_lists":
		if strings.Contains(result, "- ") || strings.Contains(result, "* ") || strings.Contains(result, "1.") {
			d.Passed = true
			d.Score = 1.0
		} else {
			d.Message = "report has no lists"
		}
	case "has_tables":
		if strings.Contains(result, "| ") && strings.Contains(result, "---") {
			d.Passed = true
			d.Score = 1.0
		} else {
			d.Message = "report has no tables"
		}
	case "min_length":
		if len(result) >= int(spec.MinValue) {
			d.Passed = true
			d.Score = 1.0
		} else {
			d.Message = fmt.Sprintf("report length %d < min %d", len(result), int(spec.MinValue))
		}
	default:
		d.Message = fmt.Sprintf("unknown structure target: %s", spec.Target)
	}
	return d
}

func gradeStepCount(spec GraderSpec, output AgentOutput) GradeDetail {
	d := GradeDetail{Type: spec.Type}
	count := float64(output.StepCount)

	if spec.MinValue > 0 && count < spec.MinValue {
		d.Message = fmt.Sprintf("step count %d < min %d", output.StepCount, int(spec.MinValue))
		d.Score = count / spec.MinValue
		return d
	}
	if spec.MaxValue > 0 && count > spec.MaxValue {
		d.Message = fmt.Sprintf("step count %d > max %d", output.StepCount, int(spec.MaxValue))
		d.Score = spec.MaxValue / count
		return d
	}

	d.Passed = true
	d.Score = 1.0
	return d
}

func gradeToolUsed(spec GraderSpec, output AgentOutput) GradeDetail {
	d := GradeDetail{Type: spec.Type, Target: spec.Target}
	for _, step := range output.Steps {
		if step.ToolName == spec.Target && step.Status == "success" {
			d.Passed = true
			d.Score = 1.0
			return d
		}
	}
	d.Message = fmt.Sprintf("tool %q was not used successfully", spec.Target)
	return d
}

func gradeNoError(spec GraderSpec, output AgentOutput) GradeDetail {
	d := GradeDetail{Type: spec.Type}
	if output.ErrorMsg == "" {
		d.Passed = true
		d.Score = 1.0
	} else {
		d.Message = fmt.Sprintf("session has error: %s", output.ErrorMsg)
	}
	return d
}

func gradeStatus(spec GraderSpec, output AgentOutput) GradeDetail {
	d := GradeDetail{Type: spec.Type, Target: spec.Target}
	if output.Status == spec.Target {
		d.Passed = true
		d.Score = 1.0
	} else {
		d.Message = fmt.Sprintf("expected status %q, got %q", spec.Target, output.Status)
	}
	return d
}

func gradeHasSteps(spec GraderSpec, output AgentOutput) GradeDetail {
	d := GradeDetail{Type: spec.Type}
	if len(output.Steps) > 0 {
		d.Passed = true
		d.Score = 1.0
	} else {
		d.Message = "session has no steps"
	}
	return d
}

// getField returns the value of a named field from the output.
func getField(field string, output AgentOutput) string {
	switch field {
	case "result":
		return output.Result
	case "status":
		return output.Status
	case "error":
		return output.ErrorMsg
	default:
		return output.Result // Default to result
	}
}
