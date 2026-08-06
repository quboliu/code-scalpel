package drawchat

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

type fakeParadigmReferenceResolver struct {
	result paradigmreference.Result
	err    error
}

func (r *fakeParadigmReferenceResolver) Resolve(context.Context, uuid.UUID, []paradigmreference.Reference) (paradigmreference.Result, error) {
	return r.result, r.err
}

func TestDrawChatRejectsParadigmReferencesBeforeSSEHeaders(t *testing.T) {
	gin.SetMode(gin.TestMode)
	userID := uuid.New()
	tests := []struct {
		name       string
		err        error
		wantStatus int
	}{
		{name: "invalid contract", err: paradigmreference.ErrInvalidReference, wantStatus: http.StatusBadRequest},
		{name: "foreign reference", err: paradigmreference.ErrReferenceNotFound, wantStatus: http.StatusNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc := NewService(nil).WithParadigmReferenceResolver(&fakeParadigmReferenceResolver{err: tt.err})
			router := gin.New()
			auth := func(c *gin.Context) {
				c.Set(middleware.ContextKeyUserID, userID)
				c.Next()
			}
			NewHandler(svc).RegisterRoutes(router.Group("/api/v1"), auth)
			body := `{"engine":"mermaid","message":"draw","paradigm_references":[{"kind":"asset","id":"` + uuid.NewString() + `"}]}`
			recorder := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, "/api/v1/draw-agent/chat", bytes.NewBufferString(body))
			req.Header.Set("Content-Type", "application/json")
			router.ServeHTTP(recorder, req)
			if recorder.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d; body=%s", recorder.Code, tt.wantStatus, recorder.Body.String())
			}
			if strings.Contains(recorder.Header().Get("Content-Type"), "text/event-stream") {
				t.Fatalf("error response committed SSE headers: %+v", recorder.Header())
			}
		})
	}
}

func TestDrawChatParadigmReferenceSnapshotFeedsPromptSSESessionAndMarker(t *testing.T) {
	paradigmID := uuid.New()
	resolved := []paradigmreference.ResolvedReference{{
		ParadigmID:      paradigmID,
		Title:           "章法",
		Origin:          models.ParadigmOriginUser,
		LatestVersionNo: 2,
	}}
	result := paradigmreference.Result{
		PromptSection:      "## 参照章法\n\n指导性而非强制。",
		ResolvedReferences: resolved,
	}
	engine := &captureDrawEngine{events: doneEventChan()}
	svc := NewService(nil).
		WithParadigmReferenceResolver(&fakeParadigmReferenceResolver{result: result})
	svc.engine = engine
	req, err := svc.PrepareParadigmReferences(context.Background(), uuid.New(), Request{
		Engine:             "mermaid",
		Message:            "画图",
		ParadigmReferences: []paradigmreference.Reference{{Kind: "paradigm", ID: paradigmID.String()}},
	})
	if err != nil {
		t.Fatalf("prepare: %v", err)
	}
	events := runUnifiedForTest(t, svc, req)
	if len(events) == 0 || events[0].Type != "references.resolved" {
		t.Fatalf("first events = %+v, want references.resolved", events)
	}
	if !strings.Contains(engine.params.SystemPrompt, "参照章法") || !strings.Contains(engine.params.SystemPrompt, "指导性而非强制") {
		t.Fatalf("system prompt missing guidance: %q", engine.params.SystemPrompt)
	}
	if !reflect.DeepEqual(engine.params.ResolvedReferences, resolved) {
		t.Fatalf("session metadata = %+v, want %+v", engine.params.ResolvedReferences, resolved)
	}
	clean, fromMarker, found := stripResolvedReferenceMarker(engine.params.Query)
	if !found || !reflect.DeepEqual(fromMarker, resolved) || strings.Contains(clean, resolvedReferenceMarkerPrefix) {
		t.Fatalf("marker found=%v refs=%+v clean=%q", found, fromMarker, clean)
	}
}

func TestResolvedReferenceMarkerRejectsMalformedPayload(t *testing.T) {
	text := "query" + resolvedReferenceMarkerPrefix + "not-base64" + resolvedReferenceMarkerSuffix
	clean, references, found := stripResolvedReferenceMarker(text)
	if found || clean != text || references != nil {
		t.Fatalf("malformed marker accepted: found=%v clean=%q refs=%+v", found, clean, references)
	}
}
