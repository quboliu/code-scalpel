package studio

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	generation "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

func TestStudioEditStreamsSSESource(t *testing.T) {
	gin.SetMode(gin.TestMode)

	llm := &fakeStudioEditLLM{
		available: true,
		events: []generation.ChatStreamEvent{
			{Type: "text_delta", Text: "已改为从左到右的流程。\n"},
			{Type: "text_delta", Text: editedSourceMarker},
			{Type: "text_delta", Text: "\ngraph LR\n"},
			{Type: "text_delta", Text: "A --> B"},
			{Type: "finish"},
		},
	}
	handler := NewHandler(NewService(nil, nil, nil)).
		WithEditService(NewEditService(llm, fakeStudioEditCaps{vision: true, model: "gpt-4o-mini"}))
	router := gin.New()
	handler.RegisterRoutes(router.Group("/api/v1"), studioTestAuth(uuid.New()))

	body := `{"file_type":"mermaid","engine":"mermaid","source":"graph TD\nA-->B","instruction":"改成 LR","annotations":[],"images":[{"media_type":"image/png","data_base64":"aW1hZ2U="}]}`
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/v1/studio/edit", bytes.NewBufferString(body))
	req.Header.Set("Content-Type", "application/json")
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if ct := rec.Header().Get("Content-Type"); !strings.Contains(ct, "text/event-stream") {
		t.Fatalf("content-type = %q, want text/event-stream", ct)
	}
	if len(llm.lastReq.Messages) != 2 || len(llm.lastReq.Messages[1].Images) != 1 {
		t.Fatalf("vision image not sent to edit provider: %+v", llm.lastReq.Messages)
	}

	frames := parseSSEFrames(t, rec.Body.String())
	if got, want := eventTypes(frames), []string{"agent.thought", "source.delta", "source.delta", "source.final", "done"}; strings.Join(got, ",") != strings.Join(want, ",") {
		t.Fatalf("event types = %v, want %v\nraw:\n%s", got, want, rec.Body.String())
	}

	accumulated := ""
	for _, frame := range frames {
		if frame.event != "source.delta" {
			continue
		}
		var data map[string]string
		if err := json.Unmarshal([]byte(frame.data), &data); err != nil {
			t.Fatalf("decode delta data: %v", err)
		}
		accumulated += data["chunk"]
	}

	var final map[string]any
	for _, frame := range frames {
		if frame.event == "source.final" {
			if err := json.Unmarshal([]byte(frame.data), &final); err != nil {
				t.Fatalf("decode final data: %v", err)
			}
			break
		}
	}
	if final == nil {
		t.Fatal("missing source.final")
	}
	if final["source"] != accumulated || final["edited_source"] != accumulated {
		t.Fatalf("final source = %v/%v, accumulated delta = %q", final["source"], final["edited_source"], accumulated)
	}
	if final["rationale"] != "已改为从左到右的流程。" {
		t.Fatalf("rationale = %v", final["rationale"])
	}
	if final["vision_used"] != true {
		t.Fatalf("vision_used = %v, want true", final["vision_used"])
	}
}

type fakeStudioEditLLM struct {
	available bool
	events    []generation.ChatStreamEvent
	lastReq   generation.ChatCompletionRequest
}

func (f *fakeStudioEditLLM) Available() bool { return f.available }

func (f *fakeStudioEditLLM) CompleteChatStreamEvents(_ context.Context, req generation.ChatCompletionRequest) (<-chan generation.ChatStreamEvent, error) {
	f.lastReq = req
	ch := make(chan generation.ChatStreamEvent, len(f.events))
	for _, ev := range f.events {
		ch <- ev
	}
	close(ch)
	return ch, nil
}

type fakeStudioEditCaps struct {
	vision bool
	model  string
}

func (f fakeStudioEditCaps) ResolvedGenerationModel(context.Context) string { return f.model }
func (f fakeStudioEditCaps) SupportsVision(context.Context) bool            { return f.vision }

type sseFrame struct {
	event string
	data  string
}

func parseSSEFrames(t *testing.T, raw string) []sseFrame {
	t.Helper()
	var frames []sseFrame
	var cur sseFrame
	scanner := bufio.NewScanner(strings.NewReader(raw))
	for scanner.Scan() {
		line := scanner.Text()
		switch {
		case strings.HasPrefix(line, "event: "):
			cur.event = strings.TrimPrefix(line, "event: ")
		case strings.HasPrefix(line, "data: "):
			cur.data = strings.TrimPrefix(line, "data: ")
		case line == "":
			if cur.event != "" {
				frames = append(frames, cur)
				cur = sseFrame{}
			}
		}
	}
	if err := scanner.Err(); err != nil {
		t.Fatalf("scan SSE: %v", err)
	}
	return frames
}

func eventTypes(frames []sseFrame) []string {
	out := make([]string, 0, len(frames))
	for _, frame := range frames {
		out = append(out, frame.event)
	}
	return out
}
