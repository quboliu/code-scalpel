package paradigmextraction

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/events"
)

// AnalysisCompletedSubscriber converts the durable analysis.completed event
// into codeset extraction work. It is intentionally a subscriber instead of a
// worker post-success hook, keeping code analysis latency and failure semantics
// independent from the expensive reverse-design pipeline.
type AnalysisCompletedSubscriber struct{ queue Enqueuer }

func NewAnalysisCompletedSubscriber(queue Enqueuer) *AnalysisCompletedSubscriber {
	return &AnalysisCompletedSubscriber{queue: queue}
}

func (s *AnalysisCompletedSubscriber) HandleEvents(ctx context.Context, batch []events.Event) error {
	if s == nil || s.queue == nil {
		return fmt.Errorf("codeset analysis subscriber queue is not configured")
	}
	for _, event := range batch {
		if event.Type != events.TypeAnalysisCompleted {
			continue
		}
		projectID, err := projectIDFromAnalysisPayload(event.Payload)
		if err != nil {
			return err
		}
		if err := s.queue.Enqueue(ctx, models.ParadigmAssetKindCodeset, projectID); err != nil {
			return err
		}
	}
	return nil
}

func projectIDFromAnalysisPayload(payload map[string]any) (uuid.UUID, error) {
	if payload == nil {
		return uuid.Nil, errorsInvalidAnalysisEvent("payload is missing")
	}
	raw, ok := payload["project_id"]
	if !ok {
		return uuid.Nil, errorsInvalidAnalysisEvent("project_id is missing")
	}
	id, err := uuid.Parse(fmt.Sprint(raw))
	if err != nil || id == uuid.Nil {
		return uuid.Nil, errorsInvalidAnalysisEvent("project_id is invalid")
	}
	return id, nil
}

type errorsInvalidAnalysisEvent string

func (e errorsInvalidAnalysisEvent) Error() string {
	return "invalid analysis.completed event: " + string(e)
}
