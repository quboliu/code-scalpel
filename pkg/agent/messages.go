package agent

import "encoding/json"

// Role represents a message participant in the LLM conversation.
type Role string

const (
	RoleSystem    Role = "system"
	RoleUser      Role = "user"
	RoleAssistant Role = "assistant"
	RoleTool      Role = "tool"
)

// Message is a single message in the LLM conversation.
// It mirrors the Claude/OpenAI messages API format.
type Message struct {
	Role    Role           `json:"role"`
	Content []ContentBlock `json:"content"`
}

// TextMessage is a convenience constructor for a simple text message.
func TextMessage(role Role, text string) Message {
	return Message{
		Role: role,
		Content: []ContentBlock{
			{Type: "text", Text: text},
		},
	}
}

// ContentBlock represents a single block within a message's content.
// It can be text, a tool_use request, or a tool_result response.
type ContentBlock struct {
	// Type discriminator: "text", "tool_use", "tool_result"
	Type string `json:"type"`

	// --- type=text ---
	Text string `json:"text,omitempty"`

	// --- type=tool_use ---
	ToolUseID string          `json:"id,omitempty"`    // Unique ID for this tool_use
	ToolName  string          `json:"name,omitempty"`  // Tool name
	Input     json.RawMessage `json:"input,omitempty"` // Tool arguments as JSON

	// --- type=tool_result ---
	ToolUseIDRef string `json:"tool_use_id,omitempty"` // References the tool_use ID
	Content      string `json:"content,omitempty"`     // Tool execution result
	IsError      bool   `json:"is_error,omitempty"`    // Whether the tool call failed
}

// StopReason indicates why the LLM stopped generating.
type StopReason string

const (
	StopReasonEndTurn   StopReason = "end_turn"   // LLM decided to stop
	StopReasonToolUse   StopReason = "tool_use"   // LLM wants to call tools
	StopReasonMaxTokens StopReason = "max_tokens" // Hit token limit
)

// ExtractText returns all text content blocks concatenated from a message.
func ExtractText(blocks []ContentBlock) string {
	var parts []string
	for i := range blocks {
		b := blocks[i]
		if b.Type == "text" && b.Text != "" {
			parts = append(parts, b.Text)
		}
	}
	if len(parts) == 0 {
		return ""
	}
	result := parts[0]
	for i := 1; i < len(parts); i++ {
		result += "\n" + parts[i]
	}
	return result
}

// ExtractToolUses returns all tool_use blocks from content.
func ExtractToolUses(blocks []ContentBlock) []ContentBlock {
	var uses []ContentBlock
	for i := range blocks {
		b := blocks[i]
		if b.Type == "tool_use" {
			uses = append(uses, b)
		}
	}
	return uses
}

// ToolResultBlock creates a tool_result content block.
func ToolResultBlock(toolUseID string, result string, isError bool) ContentBlock {
	return ContentBlock{
		Type:         "tool_result",
		ToolUseIDRef: toolUseID,
		Content:      result,
		IsError:      isError,
	}
}
