package paradigmextraction

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/events"
)

type recordingEnqueuer struct {
	calls []struct {
		kind models.ParadigmAssetKind
		id   uuid.UUID
	}
}

func (e *recordingEnqueuer) Enqueue(_ context.Context, kind models.ParadigmAssetKind, id uuid.UUID) error {
	e.calls = append(e.calls, struct {
		kind models.ParadigmAssetKind
		id   uuid.UUID
	}{kind, id})
	return nil
}

func TestAnalysisCompletedSubscriberEnqueuesOnlyCodesets(t *testing.T) {
	projectID := uuid.New()
	queue := &recordingEnqueuer{}
	subscriber := NewAnalysisCompletedSubscriber(queue)
	err := subscriber.HandleEvents(t.Context(), []events.Event{{Type: events.TypeAssetPublished}, {Type: events.TypeAnalysisCompleted, Payload: map[string]any{"project_id": projectID.String()}}})
	if err != nil {
		t.Fatalf("HandleEvents: %v", err)
	}
	if len(queue.calls) != 1 || queue.calls[0].kind != models.ParadigmAssetKindCodeset || queue.calls[0].id != projectID {
		t.Fatalf("calls = %#v", queue.calls)
	}
}

func TestAnalysisCompletedSubscriberRejectsMalformedPayload(t *testing.T) {
	err := NewAnalysisCompletedSubscriber(&recordingEnqueuer{}).HandleEvents(t.Context(), []events.Event{{Type: events.TypeAnalysisCompleted, Payload: map[string]any{"project_id": "invalid"}}})
	if err == nil {
		t.Fatal("expected malformed event error")
	}
}
