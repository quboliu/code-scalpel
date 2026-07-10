package agent

import (
	"fmt"
	"regexp"
	"strings"
)

// RiskLevel classifies the risk of a tool execution.
type RiskLevel string

const (
	RiskNone    RiskLevel = "none"    // Read-only queries, no risk
	RiskLow     RiskLevel = "low"     // Write operations, reversible
	RiskMedium  RiskLevel = "medium"  // Write operations, significant impact
	RiskHigh    RiskLevel = "high"    // Irreversible or sensitive operations
	RiskBlocked RiskLevel = "blocked" // Execution forbidden
)

// riskOrder maps risk levels to numeric values for comparison.
var riskOrder = map[RiskLevel]int{
	RiskNone: 0, RiskLow: 1, RiskMedium: 2, RiskHigh: 3, RiskBlocked: 4,
}

// RiskAtLeast returns true if level >= threshold.
func RiskAtLeast(level, threshold RiskLevel) bool {
	return riskOrder[level] >= riskOrder[threshold]
}

// ClassificationRule defines how a tool or argument pattern maps to a risk level.
type ClassificationRule struct {
	ToolName    string       // "*" = any tool, empty = skip check
	Category    ToolCategory // empty = skip check
	ReadOnly    *bool        // nil = skip check
	ArgPatterns []string     // regex patterns on serialized args that escalate risk
	Level       RiskLevel
}

// SafetyClassifier evaluates tool calls and returns a risk level.
type SafetyClassifier struct {
	rules          []ClassificationRule
	compiledArgRe  map[int][]*regexp.Regexp // rule index → compiled patterns
	dangerPatterns []*regexp.Regexp         // universal dangerous patterns
}

// NewSafetyClassifier creates a classifier with default rules.
func NewSafetyClassifier() *SafetyClassifier {
	readOnlyTrue := true
	readOnlyFalse := false

	sc := &SafetyClassifier{
		rules: []ClassificationRule{
			// Read-only tools are always safe
			{ToolName: "*", ReadOnly: &readOnlyTrue, Level: RiskNone},
			// Write-capable generation tools
			{ToolName: "generate_with_template", ReadOnly: &readOnlyFalse, Level: RiskLow},
			{ToolName: "persist_artifact", ReadOnly: &readOnlyFalse, Level: RiskLow},
			// Future: file modification tools
			{ToolName: "write_file", Level: RiskMedium},
			{ToolName: "edit_file", Level: RiskMedium},
			{ToolName: "delete_file", Level: RiskHigh},
			// Future: shell execution
			{ToolName: "execute_shell", Level: RiskHigh},
			{ToolName: "run_command", Level: RiskHigh},
		},
		dangerPatterns: compileDangerPatterns(),
	}

	// Pre-compile arg patterns
	sc.compiledArgRe = make(map[int][]*regexp.Regexp)
	for i, rule := range sc.rules {
		if len(rule.ArgPatterns) > 0 {
			var compiled []*regexp.Regexp
			for _, pattern := range rule.ArgPatterns {
				if re, err := regexp.Compile(pattern); err == nil {
					compiled = append(compiled, re)
				}
			}
			sc.compiledArgRe[i] = compiled
		}
	}

	return sc
}

// compileDangerPatterns returns compiled regexes for universal injection detection.
func compileDangerPatterns() []*regexp.Regexp {
	patterns := []string{
		`(?i);\s*(drop|delete|truncate|alter)\s+`, // SQL injection
		`(?i)(rm\s+-rf|chmod\s+777|curl.*\|.*sh)`, // Shell injection
		`\.\./\.\./`,                  // Path traversal
		`(?i)(eval|exec|system)\s*\(`, // Code injection
	}
	var compiled []*regexp.Regexp
	for _, p := range patterns {
		if re, err := regexp.Compile(p); err == nil {
			compiled = append(compiled, re)
		}
	}
	return compiled
}

// Classify evaluates a tool call and returns its risk level.
// It checks rules in order: first match wins for the base level,
// then danger patterns can escalate to RiskBlocked.
func (sc *SafetyClassifier) Classify(toolName string, tool Tool, args map[string]any) RiskLevel {
	// Danger patterns are injection heuristics: they are meaningful only for
	// tools whose arguments reach an interpreter / filesystem（查询、路径、
	// 未来的 shell 工具）。内容生成类工具（ToolCategoryGeneration）的参数是
	// 自由创作文本——讲 Linux 的画图意图里出现 fork()/exec() 是正当内容，
	// 曾被 `exec\s*\(` 误杀（session aa1f9a90 step 2），此类工具豁免扫描。
	argsStr := fmt.Sprintf("%v", args)
	if tool == nil || tool.Category() != ToolCategoryGeneration {
		for _, re := range sc.dangerPatterns {
			if re.MatchString(argsStr) {
				return RiskBlocked
			}
		}
	}

	// Find matching rule
	for i, rule := range sc.rules {
		if !sc.matchRule(rule, toolName, tool) {
			continue
		}

		// Check arg patterns for this rule
		if compiled, ok := sc.compiledArgRe[i]; ok {
			for _, re := range compiled {
				if re.MatchString(argsStr) {
					return rule.Level
				}
			}
			continue // arg patterns specified but didn't match
		}

		return rule.Level
	}

	// Default: if tool is read-only → none, otherwise → low
	if tool != nil && tool.IsReadOnly() {
		return RiskNone
	}
	return RiskLow
}

// matchRule checks if a rule applies to the given tool.
func (sc *SafetyClassifier) matchRule(rule ClassificationRule, toolName string, tool Tool) bool {
	// Tool name check
	if rule.ToolName != "" && rule.ToolName != "*" {
		if !strings.EqualFold(rule.ToolName, toolName) {
			return false
		}
	}

	// Category check
	if rule.Category != "" && tool != nil {
		if tool.Category() != rule.Category {
			return false
		}
	}

	// ReadOnly check
	if rule.ReadOnly != nil && tool != nil {
		if tool.IsReadOnly() != *rule.ReadOnly {
			return false
		}
	}

	return true
}

// ClassifyResult holds the classification outcome.
type ClassifyResult struct {
	Level   RiskLevel `json:"level"`
	Reason  string    `json:"reason,omitempty"`
	Blocked bool      `json:"blocked"`
}

// ClassifyWithReason returns the risk level with a human-readable reason.
func (sc *SafetyClassifier) ClassifyWithReason(toolName string, tool Tool, args map[string]any) ClassifyResult {
	level := sc.Classify(toolName, tool, args)
	result := ClassifyResult{Level: level, Blocked: level == RiskBlocked}

	switch level {
	case RiskNone:
		result.Reason = "read-only operation"
	case RiskLow:
		result.Reason = "write operation (reversible)"
	case RiskMedium:
		result.Reason = "write operation with significant impact"
	case RiskHigh:
		result.Reason = "irreversible or sensitive operation"
	case RiskBlocked:
		result.Reason = "potentially dangerous pattern detected in arguments"
	}

	return result
}
