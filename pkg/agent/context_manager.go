package agent


// BudgetAction indicates what the engine should do based on token budget.
type BudgetAction int

const (
	BudgetOK       BudgetAction = iota // Normal execution
	BudgetWarning                      // Trigger compaction, continue
	BudgetCritical                     // Token budget critical — stop early
)

// ContextManager manages context construction for the synthesizer and native loop.
// It handles token budget tracking and history compaction for synthesis.
type ContextManager struct {
	tokenBudget int // per-session token budget (0 = unlimited)
}

// NewContextManager creates a context manager with the given token budget.
func NewContextManager(tokenBudget int) *ContextManager {
	return &ContextManager{tokenBudget: tokenBudget}
}

// CompactHistoryForSynthesis applies compaction for the synthesizer.
// Keeps the last 5 steps in full; earlier successful steps are compacted to 500 chars.
func (cm *ContextManager) CompactHistoryForSynthesis(history []stepRecord) []stepRecord {
	if len(history) <= 5 {
		return history
	}

	compacted := make([]stepRecord, len(history))
	cutoff := len(history) - 5

	for i, step := range history {
		switch {
		case i >= cutoff:
			compacted[i] = step
		case step.Status != "success":
			compacted[i] = step
		default:
			compacted[i] = stepRecord{
				Number:   step.Number,
				ToolName: step.ToolName,
				Status:   step.Status,
				Output:   compactOutputForSynthesis(step.Output),
				Error:    step.Error,
			}
		}
	}
	return compacted
}

// compactOutputForSynthesis reduces output for synthesis context (more generous).
func compactOutputForSynthesis(output string) string {
	if len(output) <= 500 {
		return output
	}
	return output[:400] + "\n...(数据已压缩)...\n" + output[len(output)-80:]
}

// CheckBudget evaluates the current token consumption against the budget.
func (cm *ContextManager) CheckBudget(promptTokens, completionTokens int) BudgetAction {
	if cm.tokenBudget <= 0 {
		return BudgetOK
	}

	total := promptTokens + completionTokens
	ratio := float64(total) / float64(cm.tokenBudget)

	switch {
	case ratio >= 0.9:
		return BudgetCritical
	case ratio >= 0.7:
		return BudgetWarning
	default:
		return BudgetOK
	}
}

