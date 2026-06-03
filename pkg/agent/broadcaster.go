package agent

import (
	"log/slog"
	"sync"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// Event represents a real-time event from an agent session.
type Event struct {
	Type string `json:"type"` // step_start, step_complete, session_done, error
	Data any    `json:"data"`
}

// StepStartData is sent when a tool execution begins.
type StepStartData struct {
	StepNumber int    `json:"step_number"`
	StepType   string `json:"step_type"`
	ToolName   string `json:"tool_name,omitempty"`
	Reasoning  string `json:"reasoning,omitempty"`
}

// StepCompleteData is sent when a tool execution finishes.
type StepCompleteData struct {
	StepNumber int    `json:"step_number"`
	StepType   string `json:"step_type"`
	ToolName   string `json:"tool_name,omitempty"`
	Status     string `json:"status"`
	DurationMs int    `json:"duration_ms"`
	Output     string `json:"output,omitempty"`
	// Result carries the concrete typed tool result (e.g. []neo4jclient.EntitySummary
	// or *neo4jclient.CypherQueryResult) for in-process consumers such as the QA
	// side-panel builder, which type-switch on it instead of re-parsing Output.
	//
	// It is `json:"-"` on purpose: the SSE wire contract is unchanged (the string
	// Output still feeds draw/cody adapters and the frontend), and Result is only
	// populated when the executor implements TypedToolExecutor (graph tools do).
	Result any `json:"-"`
}

// SessionDoneData is sent when the session completes.
type SessionDoneData struct {
	Status   string `json:"status"`
	Result   string `json:"result,omitempty"`
	ErrorMsg string `json:"error_message,omitempty"`
}

// broadcaster manages per-session event subscribers.
type broadcaster struct {
	mu          sync.Mutex
	subscribers map[uuid.UUID][]chan Event
}

func newBroadcaster() *broadcaster {
	return &broadcaster{
		subscribers: make(map[uuid.UUID][]chan Event),
	}
}

// Subscribe returns a channel that will receive events for the given session.
// The caller must call Unsubscribe when done.
func (b *broadcaster) Subscribe(sessionID uuid.UUID) chan Event {
	ch := make(chan Event, 32)
	b.mu.Lock()
	b.subscribers[sessionID] = append(b.subscribers[sessionID], ch)
	b.mu.Unlock()
	return ch
}

// Unsubscribe removes a subscriber channel.
func (b *broadcaster) Unsubscribe(sessionID uuid.UUID, ch chan Event) {
	b.mu.Lock()
	defer b.mu.Unlock()
	subs := b.subscribers[sessionID]
	for i, sub := range subs {
		if sub == ch {
			b.subscribers[sessionID] = append(subs[:i], subs[i+1:]...)
			close(ch)
			break
		}
	}
	if len(b.subscribers[sessionID]) == 0 {
		delete(b.subscribers, sessionID)
	}
}

// emit sends an event to all subscribers of a session.
func (b *broadcaster) emit(sessionID uuid.UUID, event Event) {
	b.mu.Lock()
	subs := make([]chan Event, len(b.subscribers[sessionID]))
	copy(subs, b.subscribers[sessionID])
	b.mu.Unlock()

	for _, ch := range subs {
		select {
		case ch <- event:
		default:
			// Backpressure: drop oldest event to make room, then push new event
			select {
			case <-ch: // discard oldest
				select {
				case ch <- event:
				default:
				}
			default:
			}
			metrics.AgentEventDropsTotal.Inc()
			slog.Warn("agent: event dropped for slow subscriber", "session_id", sessionID, "event_type", event.Type)
		}
	}
}
