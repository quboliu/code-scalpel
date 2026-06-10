package agent

import "sync"

// TokenUsage holds the real token usage from an API response.
// When available, this is far more accurate than character-based estimation.
type TokenUsage struct {
	InputTokens              int `json:"input_tokens"`
	OutputTokens             int `json:"output_tokens"`
	CacheCreationInputTokens int `json:"cache_creation_input_tokens,omitempty"`
	CacheReadInputTokens     int `json:"cache_read_input_tokens,omitempty"`
}

// ContextTokens returns the total context window occupation.
func (u TokenUsage) ContextTokens() int {
	return u.InputTokens + u.CacheCreationInputTokens + u.CacheReadInputTokens + u.OutputTokens
}

// ProviderTokenStats holds per-provider cumulative token statistics.
type ProviderTokenStats struct {
	TotalInput  int `json:"total_input"`
	TotalOutput int `json:"total_output"`
	CallCount   int `json:"call_count"`
}

// TokenTracker tracks real token usage across a session, with per-provider breakdown.
type TokenTracker struct {
	mu           sync.Mutex
	lastUsage    *TokenUsage
	lastProvider string
	totalInput   int
	totalOutput  int
	byProvider   map[string]*ProviderTokenStats
}

// NewTokenTracker creates an empty tracker.
func NewTokenTracker() *TokenTracker {
	return &TokenTracker{
		byProvider: make(map[string]*ProviderTokenStats),
	}
}

// Update records a new API response's token usage (provider-unaware, backward compat).
func (t *TokenTracker) Update(usage TokenUsage) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.lastUsage = &usage
	t.totalInput += usage.InputTokens
	t.totalOutput += usage.OutputTokens
}

// UpdateWithProvider records token usage tagged with the provider name.
func (t *TokenTracker) UpdateWithProvider(provider string, usage TokenUsage) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.lastUsage = &usage
	t.lastProvider = provider
	t.totalInput += usage.InputTokens
	t.totalOutput += usage.OutputTokens

	stats, ok := t.byProvider[provider]
	if !ok {
		stats = &ProviderTokenStats{}
		t.byProvider[provider] = stats
	}
	stats.TotalInput += usage.InputTokens
	stats.TotalOutput += usage.OutputTokens
	stats.CallCount++
}

// UpdateFromCounts records usage from simple prompt/completion counts
// (fallback when TokenUsage is not available).
func (t *TokenTracker) UpdateFromCounts(promptTokens, completionTokens int) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.lastUsage = &TokenUsage{
		InputTokens:  promptTokens,
		OutputTokens: completionTokens,
	}
	t.totalInput += promptTokens
	t.totalOutput += completionTokens
}

// LastContextTokens returns the context window usage from the most recent API call.
func (t *TokenTracker) LastContextTokens() int {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.lastUsage == nil {
		return 0
	}
	return t.lastUsage.ContextTokens()
}

// LastProvider returns the provider name from the most recent API call.
func (t *TokenTracker) LastProvider() string {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.lastProvider
}

// TotalTokens returns cumulative (input, output) tokens.
func (t *TokenTracker) TotalTokens() (int, int) {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.totalInput, t.totalOutput
}

// ByProvider returns a snapshot of per-provider token statistics.
func (t *TokenTracker) ByProvider() map[string]*ProviderTokenStats {
	t.mu.Lock()
	defer t.mu.Unlock()
	result := make(map[string]*ProviderTokenStats, len(t.byProvider))
	for k, v := range t.byProvider {
		cp := *v
		result[k] = &cp
	}
	return result
}

// EstimateTokens provides a rough token estimate from text.
// Chinese text averages ~1.5 chars per token; English ~4 chars per token.
func EstimateTokens(text string) int {
	chineseChars := 0
	otherChars := 0
	for _, r := range text {
		if r >= 0x4E00 && r <= 0x9FFF {
			chineseChars++
		} else {
			otherChars++
		}
	}
	return int(float64(chineseChars)/1.5) + otherChars/4
}

// EstimateMessagesTokens estimates tokens for a message list.
func EstimateMessagesTokens(messages []Message) int {
	total := 0
	for i := range messages {
		msg := messages[i]
		for j := range msg.Content {
			block := msg.Content[j]
			switch block.Type {
			case "text":
				total += EstimateTokens(block.Text)
			case "tool_use":
				total += EstimateTokens(block.ToolName) + EstimateTokens(string(block.Input))
			case "tool_result":
				total += EstimateTokens(block.Content)
			}
		}
	}
	return total
}
