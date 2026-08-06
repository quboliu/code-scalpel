package agent

import "context"

// StreamEvent represents a single event from a streaming LLM response.
type StreamEvent struct {
	// Type discriminator:
	//   "text_delta"          — incremental text output
	//   "thinking_delta"      — incremental thinking/reasoning text
	//   "tool_use_start"      — a new tool_use block begins
	//   "tool_use_delta"      — incremental tool_use input JSON
	//   "tool_use_end"        — tool_use input is complete
	//   "content_block_stop"  — a content block finished
	//   "message_start"       — response started
	//   "message_delta"       — response metadata update (stop_reason)
	//   "message_end"         — response complete with usage
	//   "error"               — stream error
	Type string

	// --- text_delta / thinking_delta ---
	Text string

	// --- tool_use_start / tool_use_delta / tool_use_end ---
	ToolUseID string
	ToolName  string // only on tool_use_start
	InputJSON string // partial on delta, full on end

	// --- message_delta / message_end ---
	StopReason       StopReason
	PromptTokens     int
	CompletionTokens int

	// --- error ---
	Error error
}

// StreamingChatCompletionProvider extends ChatCompletionProvider with
// streaming support. The agent loop prefers this when available.
type StreamingChatCompletionProvider interface {
	ChatCompletionProvider

	// ChatCompleteStream sends a streaming request. The returned channel
	// emits events as they arrive. The channel is closed when the response
	// is complete or an error occurs (signaled by a StreamEvent with Type="error").
	//
	// The caller must drain the channel to avoid goroutine leaks.
	// Canceling ctx stops the stream.
	ChatCompleteStream(ctx context.Context, req ChatCompletionRequest) (<-chan StreamEvent, error)

	// SupportsStreaming returns true if this provider supports streaming.
	SupportsStreaming() bool
}

// pendingToolUse tracks a tool_use block being assembled from stream events.
type pendingToolUse struct {
	ID       string
	Name     string
	InputBuf []byte // accumulated partial JSON
	Complete bool
}

// StreamAssembler collects stream events and assembles them into
// a ChatCompletionResult-compatible structure. It also emits real-time
// SSE events to the broadcaster.
type StreamAssembler struct {
	textBuf    []byte
	toolUses   map[string]*pendingToolUse
	order      []string // tool_use IDs in arrival order — Result() must be deterministic
	stopReason StopReason
	usage      TokenUsage
}

// NewStreamAssembler creates an assembler.
func NewStreamAssembler() *StreamAssembler {
	return &StreamAssembler{
		toolUses: make(map[string]*pendingToolUse),
	}
}

// Feed processes a single stream event and returns the assembled
// tool_use if one just completed (nil otherwise).
func (a *StreamAssembler) Feed(event StreamEvent) *pendingToolUse {
	switch event.Type {
	case "text_delta":
		a.textBuf = append(a.textBuf, event.Text...)

	case "thinking_delta":
		// Thinking text could be buffered here for UI display
		// but is not included in the final message content

	case "tool_use_start":
		if _, exists := a.toolUses[event.ToolUseID]; !exists {
			a.order = append(a.order, event.ToolUseID)
		}
		a.toolUses[event.ToolUseID] = &pendingToolUse{
			ID:   event.ToolUseID,
			Name: event.ToolName,
		}

	case "tool_use_delta":
		if tu, ok := a.toolUses[event.ToolUseID]; ok {
			tu.InputBuf = append(tu.InputBuf, event.InputJSON...)
		}

	case "tool_use_end":
		if tu, ok := a.toolUses[event.ToolUseID]; ok {
			if event.InputJSON != "" {
				tu.InputBuf = append(tu.InputBuf[:0], event.InputJSON...)
			}
			tu.Complete = true
			return tu
		}

	case "message_delta":
		if event.StopReason != "" {
			a.stopReason = event.StopReason
		}

	case "message_end":
		if event.StopReason != "" {
			a.stopReason = event.StopReason
		}
		a.usage = TokenUsage{
			InputTokens:  event.PromptTokens,
			OutputTokens: event.CompletionTokens,
		}
	}
	return nil
}

// Result builds the final ChatCompletionResult from accumulated events.
func (a *StreamAssembler) Result() *ChatCompletionResult {
	var content []ContentBlock

	if len(a.textBuf) > 0 {
		content = append(content, ContentBlock{
			Type: "text",
			Text: string(a.textBuf),
		})
	}

	// Iterate in arrival order, not map order — PartitionToolCalls grouping and the
	// streaming/batch equivalence contract both depend on deterministic ordering.
	for _, id := range a.order {
		tu := a.toolUses[id]
		if tu == nil {
			continue
		}
		content = append(content, ContentBlock{
			Type:      "tool_use",
			ToolUseID: tu.ID,
			ToolName:  tu.Name,
			Input:     tu.InputBuf,
		})
	}

	return &ChatCompletionResult{
		Content:          content,
		StopReason:       a.stopReason,
		PromptTokens:     a.usage.InputTokens,
		CompletionTokens: a.usage.OutputTokens,
	}
}

// CompletedToolUses returns all tool_use blocks that are fully assembled.
func (a *StreamAssembler) CompletedToolUses() []*pendingToolUse {
	var completed []*pendingToolUse
	for _, tu := range a.toolUses {
		if tu.Complete {
			completed = append(completed, tu)
		}
	}
	return completed
}
