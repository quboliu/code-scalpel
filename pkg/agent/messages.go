package agent

import (
	"encoding/json"

	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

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

// TextImageMessage is a convenience constructor for a user message that carries
// text plus optional inline images for vision-capable providers.
func TextImageMessage(role Role, text string, images []generationruntime.ImagePart) Message {
	msg := TextMessage(role, text)
	for _, img := range images {
		if img.DataBase64 == "" {
			continue
		}
		mediaType := img.MediaType
		if mediaType == "" {
			mediaType = "image/png"
		}
		msg.Content = append(msg.Content, ContentBlock{
			Type:       "image",
			MediaType:  mediaType,
			DataBase64: img.DataBase64,
		})
	}
	return msg
}

// ContentBlock represents a single block within a message's content.
// It can be text, image, a tool_use request, or a tool_result response.
type ContentBlock struct {
	// Type discriminator: "text", "image", "tool_use", "tool_result"
	Type string `json:"type"`

	// --- type=text ---
	Text string `json:"text,omitempty"`

	// --- type=image ---
	MediaType  string `json:"media_type,omitempty"`
	DataBase64 string `json:"data_base64,omitempty"`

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

// ExtractImages returns all image content blocks in provider-ready form.
func ExtractImages(blocks []ContentBlock) []generationruntime.ImagePart {
	var images []generationruntime.ImagePart
	for i := range blocks {
		b := blocks[i]
		if b.Type != "image" || b.DataBase64 == "" {
			continue
		}
		mediaType := b.MediaType
		if mediaType == "" {
			mediaType = "image/png"
		}
		images = append(images, generationruntime.ImagePart{
			MediaType:  mediaType,
			DataBase64: b.DataBase64,
		})
	}
	return images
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
