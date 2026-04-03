package agent

import (
	"context"
	"log/slog"
	"sync"
)

// CompactAction indicates what the loop should do based on context window usage.
type CompactAction int

const (
	CompactNone           CompactAction = iota // Normal execution
	CompactWarning                             // Log a warning, continue
	CompactAuto                                // Trigger auto-compaction
	CompactBlocking                            // Must compact before continuing
	CompactCircuitBreaker                      // Give up compacting (too many failures)
)

// ContextWindowConfig configures context window management.
type ContextWindowConfig struct {
	// ContextWindowSize is the model's context window in tokens.
	ContextWindowSize int
	// ReservedOutputTokens is how many tokens to reserve for generation output.
	ReservedOutputTokens int
	// AutoCompactThreshold triggers auto-compact (fraction of effective window, e.g. 0.85).
	AutoCompactThreshold float64
	// WarningThreshold triggers a budget hint in the system prompt (e.g. 0.70).
	WarningThreshold float64
	// BlockingThreshold forces compact before continuing (e.g. 0.95).
	BlockingThreshold float64
	// MaxConsecutiveFailures is the circuit-breaker limit for compact retries.
	MaxConsecutiveFailures int
}

// DefaultContextWindowConfig returns sensible defaults.
func DefaultContextWindowConfig() ContextWindowConfig {
	return ContextWindowConfig{
		ContextWindowSize:      200_000,
		ReservedOutputTokens:   20_000,
		AutoCompactThreshold:   0.85,
		WarningThreshold:       0.70,
		BlockingThreshold:      0.95,
		MaxConsecutiveFailures: 3,
	}
}

// CompactResult holds the outcome of a compaction.
type CompactResult struct {
	Strategy     string
	BeforeTokens int
	AfterTokens  int
}

// ContextWindowManager monitors context window usage and triggers compaction.
type ContextWindowManager struct {
	mu                  sync.Mutex
	cfg                 ContextWindowConfig
	tracker             *TokenTracker
	registry            *ProviderRegistry // optional: for per-provider window sizes
	consecutiveFailures int
	strategies          []CompactStrategy
}

// NewContextWindowManager creates a new context window manager.
func NewContextWindowManager(cfg ContextWindowConfig, tracker *TokenTracker, strategies []CompactStrategy) *ContextWindowManager {
	return &ContextWindowManager{
		cfg:        cfg,
		tracker:    tracker,
		strategies: strategies,
	}
}

// SetProviderRegistry sets the provider registry for dynamic window size lookup.
func (m *ContextWindowManager) SetProviderRegistry(registry *ProviderRegistry) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.registry = registry
}

// EffectiveWindowSize returns the context window minus the output reservation.
// If a provider registry is set, uses the active provider's window size.
func (m *ContextWindowManager) EffectiveWindowSize() int {
	windowSize := m.cfg.ContextWindowSize
	if m.registry != nil {
		providerName := m.tracker.LastProvider()
		if providerName != "" {
			if entry, err := m.registry.Get(providerName); err == nil && entry.ContextWindowSize > 0 {
				windowSize = entry.ContextWindowSize
			}
		}
	}
	return windowSize - m.cfg.ReservedOutputTokens
}

// ShouldCompact evaluates whether compaction is needed.
func (m *ContextWindowManager) ShouldCompact() CompactAction {
	m.mu.Lock()
	defer m.mu.Unlock()

	if m.consecutiveFailures >= m.cfg.MaxConsecutiveFailures {
		return CompactCircuitBreaker
	}

	contextTokens := m.tracker.LastContextTokens()
	if contextTokens == 0 {
		return CompactNone
	}

	effective := m.EffectiveWindowSize()
	ratio := float64(contextTokens) / float64(effective)

	switch {
	case ratio >= m.cfg.BlockingThreshold:
		return CompactBlocking
	case ratio >= m.cfg.AutoCompactThreshold:
		return CompactAuto
	case ratio >= m.cfg.WarningThreshold:
		return CompactWarning
	default:
		return CompactNone
	}
}

// UsagePercent returns the current context window usage as a percentage (0-100).
func (m *ContextWindowManager) UsagePercent() float64 {
	contextTokens := m.tracker.LastContextTokens()
	effective := m.EffectiveWindowSize()
	if effective <= 0 {
		return 0
	}
	return float64(contextTokens) * 100 / float64(effective)
}

// RunCompact applies compaction strategies in order until one succeeds.
func (m *ContextWindowManager) RunCompact(ctx context.Context, messages []Message) ([]Message, *CompactResult, error) {
	for _, strategy := range m.strategies {
		compacted, err := strategy.Compact(ctx, messages)
		if err != nil {
			slog.Warn("agent: compact strategy failed",
				"strategy", strategy.Name(), "error", err)
			continue
		}

		beforeTokens := EstimateMessagesTokens(messages)
		afterTokens := EstimateMessagesTokens(compacted)

		if afterTokens < beforeTokens {
			return compacted, &CompactResult{
				Strategy:     strategy.Name(),
				BeforeTokens: beforeTokens,
				AfterTokens:  afterTokens,
			}, nil
		}
		// Strategy didn't reduce tokens, try next
	}

	return messages, nil, nil
}

// RecordSuccess resets the consecutive-failure counter.
func (m *ContextWindowManager) RecordSuccess() {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.consecutiveFailures = 0
}

// RecordFailure increments the consecutive-failure counter.
func (m *ContextWindowManager) RecordFailure() {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.consecutiveFailures++
	if m.consecutiveFailures >= m.cfg.MaxConsecutiveFailures {
		slog.Warn("agent: compact circuit breaker tripped",
			"consecutive_failures", m.consecutiveFailures)
	}
}
