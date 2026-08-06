package generation

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
)

type retryRoundTripFunc func(*http.Request) (*http.Response, error)

func (f retryRoundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}

func TestAnthropicDoRequestRetriesNetworkErrorThenSucceeds(t *testing.T) {
	attempts := 0
	client := NewAnthropicClient(AnthropicClientConfig{
		BaseURL:   "https://anthropic.test",
		APIKey:    "test-key",
		Model:     "claude-test",
		MaxTokens: 16,
	})
	client.httpClient = &http.Client{Transport: retryRoundTripFunc(func(req *http.Request) (*http.Response, error) {
		attempts++
		if attempts == 1 {
			return nil, io.ErrUnexpectedEOF
		}
		return httpResponse(http.StatusOK, `{
			"id":"msg_1",
			"type":"message",
			"role":"assistant",
			"content":[{"type":"text","text":"ok"}],
			"model":"claude-test",
			"stop_reason":"end_turn",
			"usage":{"input_tokens":3,"output_tokens":2}
		}`), nil
	})}

	result, err := client.doRequest(context.Background(), anthropicTestRequest(t))
	if err != nil {
		t.Fatalf("doRequest() error = %v", err)
	}
	if attempts != 2 {
		t.Fatalf("attempts = %d, want 2", attempts)
	}
	if result.ID != "msg_1" || result.Content[0].Text != "ok" {
		t.Fatalf("unexpected response: %+v", result)
	}
}

func TestAnthropicDoRequestCanceledContextDoesNotRetry(t *testing.T) {
	attempts := 0
	client := NewAnthropicClient(AnthropicClientConfig{
		BaseURL: "https://anthropic.test",
		APIKey:  "test-key",
		Model:   "claude-test",
	})
	client.httpClient = &http.Client{Transport: retryRoundTripFunc(func(req *http.Request) (*http.Response, error) {
		attempts++
		return nil, errors.New("transport should not be called")
	})}

	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	_, err := client.doRequest(ctx, anthropicTestRequest(t))
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("doRequest() error = %v, want context.Canceled", err)
	}
	if attempts != 0 {
		t.Fatalf("attempts = %d, want 0", attempts)
	}
}

func TestOpenAICompatibleDoChatRequestDoesNotRetry4xx(t *testing.T) {
	attempts := 0
	client := NewOpenAICompatibleClient(OpenAIClientConfig{
		Name:    "openai-test",
		BaseURL: "https://openai.test",
		APIKey:  "test-key",
		Model:   "test-model",
	})
	client.httpClient = &http.Client{Transport: retryRoundTripFunc(func(req *http.Request) (*http.Response, error) {
		attempts++
		return httpResponse(http.StatusBadRequest, `{"error":"bad request"}`), nil
	})}

	resp, err := client.doChatRequest(context.Background(), []byte(`{"model":"test-model"}`), false)
	if err != nil {
		t.Fatalf("doChatRequest() error = %v", err)
	}
	defer resp.Body.Close()
	if attempts != 1 {
		t.Fatalf("attempts = %d, want 1", attempts)
	}
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want %d", resp.StatusCode, http.StatusBadRequest)
	}
}

func TestOpenAICompatibleDoChatRequestRetries5xxThenSucceeds(t *testing.T) {
	attempts := 0
	client := NewOpenAICompatibleClient(OpenAIClientConfig{
		Name:    "openai-test",
		BaseURL: "https://openai.test",
		APIKey:  "test-key",
		Model:   "test-model",
	})
	client.httpClient = &http.Client{Transport: retryRoundTripFunc(func(req *http.Request) (*http.Response, error) {
		attempts++
		if attempts == 1 {
			return httpResponse(http.StatusBadGateway, `{"error":"upstream"}`), nil
		}
		return httpResponse(http.StatusOK, `{"id":"ok"}`), nil
	})}

	resp, err := client.doChatRequest(context.Background(), []byte(`{"model":"test-model"}`), false)
	if err != nil {
		t.Fatalf("doChatRequest() error = %v", err)
	}
	defer resp.Body.Close()
	if attempts != 2 {
		t.Fatalf("attempts = %d, want 2", attempts)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want %d", resp.StatusCode, http.StatusOK)
	}
}

func anthropicTestRequest(t *testing.T) anthropicRequest {
	t.Helper()
	content, err := json.Marshal("hello")
	if err != nil {
		t.Fatalf("marshal content: %v", err)
	}
	return anthropicRequest{
		Model:     "claude-test",
		MaxTokens: 16,
		Messages:  []anthropicMessage{{Role: "user", Content: content}},
	}
}

func httpResponse(status int, body string) *http.Response {
	return &http.Response{
		StatusCode: status,
		Header:     make(http.Header),
		Body:       io.NopCloser(strings.NewReader(body)),
	}
}
