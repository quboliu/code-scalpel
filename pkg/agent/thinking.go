package agent

// ThinkingMode controls extended thinking behavior.
type ThinkingMode string

const (
	// ThinkingDisabled turns off extended thinking.
	ThinkingDisabled ThinkingMode = "disabled"
	// ThinkingEnabled uses a fixed thinking budget.
	ThinkingEnabled ThinkingMode = "enabled"
	// ThinkingAdaptive lets the model decide how much to think.
	ThinkingAdaptive ThinkingMode = "adaptive"
)

// ThinkingConfig configures extended thinking for LLM requests.
type ThinkingConfig struct {
	Mode         ThinkingMode `json:"mode"`
	BudgetTokens int          `json:"budget_tokens,omitempty"` // only for ThinkingEnabled
}

// DefaultThinkingConfig returns adaptive thinking (the recommended default).
func DefaultThinkingConfig() ThinkingConfig {
	return ThinkingConfig{Mode: ThinkingAdaptive}
}

// IsEnabled returns true if thinking is enabled (either fixed or adaptive).
func (c ThinkingConfig) IsEnabled() bool {
	return c.Mode == ThinkingEnabled || c.Mode == ThinkingAdaptive
}
