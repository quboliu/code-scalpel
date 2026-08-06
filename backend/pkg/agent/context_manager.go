package agent

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
)

// ContextManager is the consumer-owned Seam for one agent run's context
// lifecycle. Implementations keep policy, persistence, and recovery ordering
// behind the small per-run ContextSession Interface.
type ContextManager interface {
	Open(context.Context, ConversationRef) (ContextSession, error)
}

// ContextSession owns the canonical trajectory and prepares the only request
// that may cross the provider Seam.
type ContextSession interface {
	Record(context.Context, TrajectoryEntry) error
	Prepare(context.Context, PromptEnvelope) (PreparedContext, error)
}

// ConversationRef identifies the optional durable conversation behind a run.
// A nil ConversationID or UserID creates an in-memory session.
type ConversationRef struct {
	RunID          uuid.UUID
	ConversationID *uuid.UUID
	UserID         *uuid.UUID
	Surface        string
	EntityID       *uuid.UUID
	IsSidechain    bool
	AgentID        string
}

// ProviderFailureKind classifies provider failures that affect context policy.
type ProviderFailureKind string

const (
	ProviderFailureContextWindowExceeded ProviderFailureKind = "context_window_exceeded"
)

// ProviderFailure records a typed provider rejection without leaking a force
// flag or retry phase into ContextSession.Prepare.
type ProviderFailure struct {
	Kind  ProviderFailureKind
	Cause error
}

// TrajectoryEntry is one atomic observation by the ContextSession. Message is
// the canonical in-run value. DurableMessage may omit transient image payloads;
// when nil, Message itself is persisted.
type TrajectoryEntry struct {
	Message        *Message
	DurableMessage *Message
	Usage          *TokenUsage
	Failure        *ProviderFailure
}

// PromptEnvelope contains every fixed and variable input to the next provider
// call. The ContextSession supplies its canonical trajectory as Request.Messages.
type PromptEnvelope struct {
	Request          ChatCompletionRequest
	Provider         string
	ContextLimit     int
	OutputReserve    int
	RunTokenBudget   int
	RefetchableTools map[string]bool
}

// ContextPrepareAction is the observable outcome of Prepare.
type ContextPrepareAction string

const (
	ContextPrepareUnchanged ContextPrepareAction = "unchanged"
	ContextPrepareReduced   ContextPrepareAction = "reduced"
	ContextPrepareCompacted ContextPrepareAction = "compacted"
)

// ContextPrepareReport exposes low-cardinality evidence without exposing the
// implementation's internal plan or phase ordering.
type ContextPrepareReport struct {
	Action        ContextPrepareAction
	BeforeTokens  int
	AfterTokens   int
	SoftLimit     int
	HardLimit     int
	ReactiveRetry bool
}

// PreparedContext is the sole provider-ready request for a round.
type PreparedContext struct {
	Request ChatCompletionRequest
	Report  ContextPrepareReport
}

var (
	ErrTrajectoryCorrupt = errors.New("context trajectory is corrupt")
	ErrHistoryConflict   = errors.New("conversation history changed concurrently")
	ErrBudgetExhausted   = errors.New("context budget exhausted")
)

// BudgetExhaustedError carries the final context decision after automatic
// compaction and the single reactive recovery have made no safe progress.
type BudgetExhaustedError struct {
	Reason       string
	BeforeTokens int
	AfterTokens  int
	Limit        int
	Cause        error
}

func (e *BudgetExhaustedError) Error() string {
	if e == nil {
		return ErrBudgetExhausted.Error()
	}
	return fmt.Sprintf("%s: %s (before=%d after=%d limit=%d)", ErrBudgetExhausted, e.Reason, e.BeforeTokens, e.AfterTokens, e.Limit)
}

func (e *BudgetExhaustedError) Unwrap() error { return e.Cause }

func (e *BudgetExhaustedError) Is(target error) bool {
	return target == ErrBudgetExhausted
}

// NewContextManager returns the non-durable Adapter used by standalone Engine
// construction and unit tests. The API composition root replaces it with the
// production contextmanager Adapter.
func NewContextManager(_ int) ContextManager {
	return volatileContextManager{}
}

type volatileContextManager struct{}

func (volatileContextManager) Open(_ context.Context, _ ConversationRef) (ContextSession, error) {
	return &volatileContextSession{}, nil
}

type volatileContextSession struct {
	messages []Message
}

func (s *volatileContextSession) Record(_ context.Context, entry TrajectoryEntry) error {
	if entry.Failure != nil && entry.Failure.Kind == ProviderFailureContextWindowExceeded {
		return &BudgetExhaustedError{Reason: "no compaction Adapter is configured", Cause: entry.Failure.Cause}
	}
	if entry.Message != nil {
		s.messages = append(s.messages, cloneMessage(*entry.Message))
	}
	return nil
}

func (s *volatileContextSession) Prepare(_ context.Context, envelope PromptEnvelope) (PreparedContext, error) {
	req := envelope.Request
	req.Messages = cloneMessages(s.messages)
	return PreparedContext{
		Request: req,
		Report:  ContextPrepareReport{Action: ContextPrepareUnchanged},
	}, nil
}

func cloneMessages(messages []Message) []Message {
	out := make([]Message, len(messages))
	for i := range messages {
		out[i] = cloneMessage(messages[i])
	}
	return out
}

func cloneMessage(message Message) Message {
	message.Content = append([]ContentBlock(nil), message.Content...)
	for i := range message.Content {
		message.Content[i].Input = append([]byte(nil), message.Content[i].Input...)
	}
	return message
}
