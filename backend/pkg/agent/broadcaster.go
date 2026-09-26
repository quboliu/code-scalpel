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
	// Result carries the concrete typed tool result (for example graph entity rows
	// or *query.CypherQueryResult) for in-process consumers such as the QA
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

// terminalRetentionCap 限制记住的"已终止会话终止事件"数量，防止内存无界增长。
// 只需覆盖 RunAnalyze 返回 → SubscribeSession 之间的毫秒级窗口，256 足够。
const terminalRetentionCap = 256

// broadcaster manages per-session event subscribers.
type broadcaster struct {
	mu          sync.Mutex
	subscribers map[uuid.UUID][]chan Event
	// terminal 记住每个会话最后的终止事件（session_done / error），供"迟到订阅者"补发：
	// RunAnalyze 异步启动后调用方才 Subscribe，若会话已终止则终止事件已发完，
	// 不记则迟到订阅者永久阻塞（生产 SSE 同病）。terminalOrder 用于有界淘汰。
	terminal      map[uuid.UUID]Event
	terminalOrder []uuid.UUID
}

func newBroadcaster() *broadcaster {
	return &broadcaster{
		subscribers: make(map[uuid.UUID][]chan Event),
		terminal:    make(map[uuid.UUID]Event),
	}
}

// isTerminalEvent 判断事件是否为会话终止信号。
func isTerminalEvent(t string) bool {
	return t == "session_done" || t == "error"
}

// Subscribe returns a channel that will receive events for the given session.
// The caller must call Unsubscribe when done.
func (b *broadcaster) Subscribe(sessionID uuid.UUID) chan Event {
	ch := make(chan Event, 32)
	b.mu.Lock()
	b.subscribers[sessionID] = append(b.subscribers[sessionID], ch)
	// 迟到订阅者：会话已终止则立即补发终止事件，避免永久阻塞（channel 有缓冲，非阻塞）。
	if term, ok := b.terminal[sessionID]; ok {
		ch <- term
	}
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
	defer b.mu.Unlock()
	// A terminal event is immutable, like the persisted session outcome. Keep
	// sends under the same lock as Unsubscribe's close; all sends are nonblocking.
	if _, done := b.terminal[sessionID]; done {
		return
	}
	// 记住终止事件，供之后迟到订阅者补发（有界淘汰最旧）。
	if isTerminalEvent(event.Type) {
		if _, exists := b.terminal[sessionID]; !exists {
			b.terminalOrder = append(b.terminalOrder, sessionID)
			if len(b.terminalOrder) > terminalRetentionCap {
				oldest := b.terminalOrder[0]
				b.terminalOrder = b.terminalOrder[1:]
				delete(b.terminal, oldest)
			}
		}
		b.terminal[sessionID] = event
	}
	for _, ch := range b.subscribers[sessionID] {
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
