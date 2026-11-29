package generation

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestDeepSeekStructuredExtractionRecoversFromAnEmptyChoice(t *testing.T) {
	var requests []oaiChatRequest
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request oaiChatRequest
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Error(err)
			return
		}
		requests = append(requests, request)
		answer := " "
		reason := "length"
		if len(requests) == 2 {
			answer = `{"markdown":"Source-backed note"}`
			reason = "stop"
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"choices": []any{map[string]any{"message": map[string]string{"content": answer}, "finish_reason": reason}}})
	}))
	defer server.Close()
	c := NewOpenAICompatibleClient(OpenAIClientConfig{Name: "deepseek", APIKey: "test", BaseURL: server.URL, Model: "test"})
	got, err := c.Complete(context.Background(), CompletionRequest{UserPrompt: "Return JSON.", MaxTokens: 2400, JSONObject: true})
	if err != nil || got == nil || !json.Valid([]byte(got.Content)) {
		t.Fatalf("structured completion: response=%v err=%v", got, err)
	}
	if len(requests) != 2 || requests[1].MaxTokens != 4800 {
		t.Fatalf("expected one bounded retry with a larger token budget; attempts=%d", len(requests))
	}
	for _, req := range requests {
		if req.ResponseFormat == nil || req.ResponseFormat.Type != "json_object" || req.Thinking == nil || req.Thinking.Type != "disabled" {
			t.Fatal("structured extraction options missing")
		}
	}
}
