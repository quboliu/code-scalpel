package api

import (
	"context"
	"encoding/json"
	"fmt"

	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/observability/tracing"
)

// Compile-time interface assertions.
var _ agent.ChatCompletionProvider = agentLLMAdapter{}
var _ agent.StreamingChatCompletionProvider = agentLLMAdapter{}

// agentLLMAdapter bridges generation.CompletionProvider to agent.CompletionProvider.
// When the inner provider also implements generation.FunctionCallingProvider,
// this adapter additionally satisfies agent.ChatCompletionProvider, enabling
// the agent loop's native tool_use mode.
type agentLLMAdapter struct {
	inner generationruntime.CompletionProvider
}

func (a agentLLMAdapter) Name() string    { return a.inner.Name() }
func (a agentLLMAdapter) Available() bool { return a.inner.Available() }

// Unwrap returns the underlying generation.CompletionProvider for tools that need it directly.
func (a agentLLMAdapter) Unwrap() any { return a.inner }
func (a agentLLMAdapter) Complete(ctx context.Context, req agent.CompletionRequest) (*agent.CompletionResult, error) {
	result, err := a.inner.Complete(ctx, generationruntime.CompletionRequest{
		Model:        req.Model,
		SystemPrompt: req.SystemPrompt,
		UserPrompt:   req.UserPrompt,
		MaxTokens:    req.MaxTokens,
		Temperature:  req.Temperature,
	})
	if err != nil {
		return nil, err
	}
	return &agent.CompletionResult{
		Provider:         result.Provider,
		Model:            result.Model,
		Content:          result.Content,
		FinishReason:     result.FinishReason,
		PromptTokens:     result.Usage.PromptTokens,
		CompletionTokens: result.Usage.CompletionTokens,
		TotalTokens:      result.Usage.TotalTokens,
	}, nil
}

// SupportsToolUse returns true when the underlying provider supports function calling.
func (a agentLLMAdapter) SupportsToolUse() bool {
	_, ok := a.inner.(generationruntime.FunctionCallingProvider)
	return ok
}

// ChatComplete bridges agent.ChatCompletionRequest to generation.ChatCompletionRequest
// and converts the response back. Falls back to error if provider doesn't support FC.
func (a agentLLMAdapter) ChatComplete(ctx context.Context, req agent.ChatCompletionRequest) (*agent.ChatCompletionResult, error) {
	ctx, span := tracing.Tracer("github.com/quboliu/code-scalpel/backend/pkg/api").Start(ctx, "llm.chat_complete")
	defer span.End()
	span.SetAttributes(
		attribute.String("llm.provider", a.inner.Name()),
		attribute.String("llm.model", req.Model),
	)

	fcProvider, ok := a.inner.(generationruntime.FunctionCallingProvider)
	if !ok {
		err := fmt.Errorf("provider %s does not support function calling", a.inner.Name())
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
		return nil, err
	}

	// Convert agent.Message -> generation.ChatMessage.
	genMsgs := make([]generationruntime.ChatMessage, 0, len(req.Messages)+1)

	systemPrompt := req.SystemPrompt
	if len(req.SystemPromptBlocks) > 0 {
		var parts []string
		for _, b := range req.SystemPromptBlocks {
			parts = append(parts, b.Text)
		}
		systemPrompt = joinStrings(parts, "\n\n")
	}
	if systemPrompt != "" {
		genMsgs = append(genMsgs, generationruntime.ChatMessage{
			Role:    "system",
			Content: generationruntime.TextContent(systemPrompt),
		})
	}

	for _, m := range req.Messages {
		genMsg := agentMsgToGenMsg(m)
		genMsgs = append(genMsgs, genMsg...)
	}

	var genTools []generationruntime.ToolDefinition
	for _, t := range req.Tools {
		genTools = append(genTools, generationruntime.ToolDefinition{
			Type: "function",
			Function: generationruntime.FunctionSchema{
				Name:        t.Name,
				Description: t.Description,
				Parameters:  t.InputSchema,
			},
		})
	}

	var toolChoice any
	if len(genTools) > 0 {
		toolChoice = "auto"
	}

	genReq := generationruntime.ChatCompletionRequest{
		Model:       req.Model,
		Messages:    genMsgs,
		Tools:       genTools,
		ToolChoice:  toolChoice,
		MaxTokens:   req.MaxTokens,
		Temperature: req.Temperature,
	}

	genResult, err := fcProvider.CompleteChat(ctx, genReq)
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
		return nil, err
	}
	span.SetAttributes(llmTokenAttrs(genResult.Usage)...)

	content := genMsgToAgentBlocks(genResult.Message)

	var stopReason agent.StopReason
	switch genResult.FinishReason {
	case "tool_calls":
		stopReason = agent.StopReasonToolUse
	case "length":
		stopReason = agent.StopReasonMaxTokens
	default:
		stopReason = agent.StopReasonEndTurn
	}

	return &agent.ChatCompletionResult{
		Provider:         a.inner.Name(),
		Model:            req.Model,
		Content:          content,
		StopReason:       stopReason,
		PromptTokens:     genResult.Usage.PromptTokens,
		CompletionTokens: genResult.Usage.CompletionTokens,
	}, nil
}

// agentMsgToGenMsg converts a single agent.Message to one or more generation.ChatMessage.
// A tool_result message produces one ChatMessage per tool_result block.
func agentMsgToGenMsg(m agent.Message) []generationruntime.ChatMessage {
	role := string(m.Role)

	switch m.Role {
	case agent.RoleAssistant:
		msg := generationruntime.ChatMessage{Role: role}
		var toolCalls []generationruntime.ToolCall
		var textParts []string
		for i := range m.Content {
			b := m.Content[i]
			switch b.Type {
			case "text":
				if b.Text != "" {
					textParts = append(textParts, b.Text)
				}
			case "tool_use":
				toolCalls = append(toolCalls, generationruntime.ToolCall{
					ID:   b.ToolUseID,
					Type: "function",
					Function: generationruntime.FunctionCall{
						Name:      b.ToolName,
						Arguments: string(b.Input),
					},
				})
			}
		}
		if len(textParts) > 0 {
			msg.Content = generationruntime.TextContent(joinStrings(textParts, "\n"))
		}
		msg.ToolCalls = toolCalls
		return []generationruntime.ChatMessage{msg}

	case agent.RoleTool:
		var msgs []generationruntime.ChatMessage
		for i := range m.Content {
			b := m.Content[i]
			if b.Type == "tool_result" {
				msgs = append(msgs, generationruntime.ChatMessage{
					Role:       "tool",
					Content:    generationruntime.TextContent(b.Content),
					ToolCallID: b.ToolUseIDRef,
				})
			}
		}
		return msgs

	default: // user, system
		text := agent.ExtractText(m.Content)
		msg := generationruntime.ChatMessage{Role: role, Content: generationruntime.TextContent(text)}
		if m.Role == agent.RoleUser {
			msg.Images = agent.ExtractImages(m.Content)
		}
		return []generationruntime.ChatMessage{msg}
	}
}

// genMsgToAgentBlocks converts a generation.ChatMessage to agent.ContentBlock slice.
func genMsgToAgentBlocks(msg generationruntime.ChatMessage) []agent.ContentBlock {
	var blocks []agent.ContentBlock

	if msg.Content != nil && *msg.Content != "" {
		blocks = append(blocks, agent.ContentBlock{
			Type: "text",
			Text: *msg.Content,
		})
	}

	for _, tc := range msg.ToolCalls {
		blocks = append(blocks, agent.ContentBlock{
			Type:      "tool_use",
			ToolUseID: tc.ID,
			ToolName:  tc.Function.Name,
			Input:     json.RawMessage(tc.Function.Arguments),
		})
	}

	return blocks
}

// joinStrings joins string slices with a separator.
func joinStrings(parts []string, sep string) string {
	if len(parts) == 0 {
		return ""
	}
	result := parts[0]
	for i := 1; i < len(parts); i++ {
		result += sep + parts[i]
	}
	return result
}

// SupportsStreaming returns true when the underlying provider supports
// fine-grained streaming with function calling.
func (a agentLLMAdapter) SupportsStreaming() bool {
	_, ok := a.inner.(generationruntime.StreamingFunctionCallingProvider)
	return ok
}

// ChatCompleteStream starts a streaming chat completion and returns a channel
// of agent.StreamEvent. Implements agent.StreamingChatCompletionProvider.
func (a agentLLMAdapter) ChatCompleteStream(ctx context.Context, req agent.ChatCompletionRequest) (<-chan agent.StreamEvent, error) {
	ctx, span := tracing.Tracer("github.com/quboliu/code-scalpel/backend/pkg/api").Start(ctx, "llm.chat_complete")
	span.SetAttributes(
		attribute.String("llm.provider", a.inner.Name()),
		attribute.String("llm.model", req.Model),
	)

	sfcProvider, ok := a.inner.(generationruntime.StreamingFunctionCallingProvider)
	if !ok {
		err := fmt.Errorf("provider %s does not support streaming function calling", a.inner.Name())
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
		span.End()
		return nil, err
	}

	genMsgs := make([]generationruntime.ChatMessage, 0, len(req.Messages)+1)

	systemPrompt := req.SystemPrompt
	if len(req.SystemPromptBlocks) > 0 {
		var parts []string
		for _, b := range req.SystemPromptBlocks {
			parts = append(parts, b.Text)
		}
		systemPrompt = joinStrings(parts, "\n\n")
	}
	if systemPrompt != "" {
		genMsgs = append(genMsgs, generationruntime.ChatMessage{
			Role:    "system",
			Content: generationruntime.TextContent(systemPrompt),
		})
	}
	for _, m := range req.Messages {
		genMsg := agentMsgToGenMsg(m)
		genMsgs = append(genMsgs, genMsg...)
	}

	var genTools []generationruntime.ToolDefinition
	for _, t := range req.Tools {
		genTools = append(genTools, generationruntime.ToolDefinition{
			Type: "function",
			Function: generationruntime.FunctionSchema{
				Name:        t.Name,
				Description: t.Description,
				Parameters:  t.InputSchema,
			},
		})
	}

	var toolChoice any
	if len(genTools) > 0 {
		toolChoice = "auto"
	}

	genReq := generationruntime.ChatCompletionRequest{
		Model:       req.Model,
		Messages:    genMsgs,
		Tools:       genTools,
		ToolChoice:  toolChoice,
		MaxTokens:   req.MaxTokens,
		Temperature: req.Temperature,
	}

	genEventCh, err := sfcProvider.CompleteChatStreamEvents(ctx, genReq)
	if err != nil {
		span.RecordError(err)
		span.SetStatus(codes.Error, err.Error())
		span.End()
		return nil, err
	}

	agentCh := make(chan agent.StreamEvent, 32)
	toolIDByIndex := make(map[int]string)

	go func() {
		defer span.End()
		defer close(agentCh)

		agentCh <- agent.StreamEvent{Type: "message_start"}

		for genEvent := range genEventCh {
			switch genEvent.Type {
			case "text_delta":
				agentCh <- agent.StreamEvent{
					Type: "text_delta",
					Text: genEvent.Text,
				}

			case "tool_use_start":
				toolIDByIndex[genEvent.ToolCallIndex] = genEvent.ToolCallID
				agentCh <- agent.StreamEvent{
					Type:      "tool_use_start",
					ToolUseID: genEvent.ToolCallID,
					ToolName:  genEvent.ToolName,
				}

			case "tool_use_delta":
				agentCh <- agent.StreamEvent{
					Type:      "tool_use_delta",
					ToolUseID: toolIDByIndex[genEvent.ToolCallIndex],
					InputJSON: genEvent.Arguments,
				}

			case "tool_use_end":
				agentCh <- agent.StreamEvent{
					Type:      "tool_use_end",
					ToolUseID: toolIDByIndex[genEvent.ToolCallIndex],
				}

			case "finish":
				span.SetAttributes(llmTokenAttrs(genEvent.Usage)...)
				var stopReason agent.StopReason
				switch genEvent.FinishReason {
				case "tool_calls":
					stopReason = agent.StopReasonToolUse
				case "length":
					stopReason = agent.StopReasonMaxTokens
				default:
					stopReason = agent.StopReasonEndTurn
				}
				agentCh <- agent.StreamEvent{
					Type:             "message_delta",
					StopReason:       stopReason,
					PromptTokens:     genEvent.Usage.PromptTokens,
					CompletionTokens: genEvent.Usage.CompletionTokens,
				}
				agentCh <- agent.StreamEvent{
					Type:             "message_end",
					StopReason:       stopReason,
					PromptTokens:     genEvent.Usage.PromptTokens,
					CompletionTokens: genEvent.Usage.CompletionTokens,
				}

			case "error":
				if genEvent.Error != nil {
					span.RecordError(genEvent.Error)
					span.SetStatus(codes.Error, genEvent.Error.Error())
				}
				agentCh <- agent.StreamEvent{
					Type:  "error",
					Error: genEvent.Error,
				}
			}
		}
	}()

	return agentCh, nil
}

func llmTokenAttrs(usage generationruntime.TokenUsage) []attribute.KeyValue {
	total := usage.TotalTokens
	if total == 0 {
		total = usage.PromptTokens + usage.CompletionTokens
	}
	return []attribute.KeyValue{
		attribute.Int("llm.tokens.prompt", usage.PromptTokens),
		attribute.Int("llm.tokens.completion", usage.CompletionTokens),
		attribute.Int("llm.tokens.total", total),
	}
}
