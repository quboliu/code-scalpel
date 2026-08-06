package artifact

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestBackfillArtifactMermaidDiagramsIsDeterministicAndIdempotent(t *testing.T) {
	withMermaidValidator(t, func(ctx context.Context, engine, source string) error {
		if strings.TrimSpace(source) == "" || strings.Contains(source, "```") || strings.Contains(source, "BAD") {
			return fmt.Errorf("parse failed")
		}
		return nil
	})
	projectID := uuid.New()
	validID := uuid.New()
	fenceID := uuid.New()
	typoID := uuid.New()
	emptyID := uuid.New()
	failedID := uuid.New()
	store := &fakeMermaidBackfillStore{
		rows: []MermaidBackfillDiagram{
			{ID: validID, Name: "valid", Source: "flowchart TD\n  A --> B", ThumbnailStatus: models.ThumbnailPending},
			{ID: fenceID, Name: "fence", Source: "```mermaid\nflowchart TD\n  A --> B\n```", ThumbnailStatus: models.ThumbnailPending},
			{ID: typoID, Name: "typo", Source: "flowchart TD\n  BAD --> A", ThumbnailStatus: models.ThumbnailPending},
			{ID: emptyID, Name: "empty", Source: "", ThumbnailStatus: models.ThumbnailPending},
			{ID: failedID, Name: "failed", Source: "flowchart TD\n  BAD --> A", ThumbnailStatus: models.ThumbnailPending},
		},
		projectIDs: map[uuid.UUID]uuid.UUID{typoID: projectID},
	}
	evidence := mapProjectEvidenceLoader{evidence: map[uuid.UUID]ProjectEvidence{projectID: sampleEvidence()}}

	report, err := BackfillArtifactMermaidDiagrams(context.Background(), store, evidence, MermaidBackfillOptions{})
	if err != nil {
		t.Fatalf("BackfillArtifactMermaidDiagrams: %v", err)
	}
	if report.Scanned != 5 || report.AlreadyValid != 1 || report.Salvaged != 1 || report.RegeneratedDeterministic != 1 || report.Placeholder != 1 || report.MarkedFailed != 1 {
		t.Fatalf("unexpected report: %+v", report)
	}
	if store.updateCount != 3 || store.markFailedCount != 1 {
		t.Fatalf("mutations = updates %d marks %d, want updates 3 marks 1", store.updateCount, store.markFailedCount)
	}

	updateCount := store.updateCount
	markCount := store.markFailedCount
	report, err = BackfillArtifactMermaidDiagrams(context.Background(), store, evidence, MermaidBackfillOptions{})
	if err != nil {
		t.Fatalf("second BackfillArtifactMermaidDiagrams: %v", err)
	}
	if store.updateCount != updateCount || store.markFailedCount != markCount {
		t.Fatalf("second run mutated rows: updates %d->%d marks %d->%d", updateCount, store.updateCount, markCount, store.markFailedCount)
	}
	if report.AlreadyValid != 4 || report.MarkedFailed != 1 {
		t.Fatalf("second report should see four valid rows and one honest failure: %+v", report)
	}
}

type fakeMermaidBackfillStore struct {
	rows            []MermaidBackfillDiagram
	projectIDs      map[uuid.UUID]uuid.UUID
	updateCount     int
	markFailedCount int
}

func (s *fakeMermaidBackfillStore) ListAIGeneratedMermaidDiagrams(ctx context.Context) ([]MermaidBackfillDiagram, error) {
	return append([]MermaidBackfillDiagram(nil), s.rows...), nil
}

func (s *fakeMermaidBackfillStore) UpdateDiagramSource(ctx context.Context, diagram MermaidBackfillDiagram, source string, reason string) error {
	for i := range s.rows {
		if s.rows[i].ID != diagram.ID {
			continue
		}
		if strings.TrimSpace(s.rows[i].Source) == strings.TrimSpace(source) {
			return nil
		}
		s.rows[i].Source = source
		s.rows[i].ThumbnailStatus = models.ThumbnailPending
		s.updateCount++
		return nil
	}
	return fmt.Errorf("diagram %s not found", diagram.ID)
}

func (s *fakeMermaidBackfillStore) MarkDiagramFailed(ctx context.Context, diagram MermaidBackfillDiagram, reason string) error {
	for i := range s.rows {
		if s.rows[i].ID != diagram.ID {
			continue
		}
		if s.rows[i].ThumbnailStatus == models.ThumbnailFailed {
			return nil
		}
		s.rows[i].ThumbnailStatus = models.ThumbnailFailed
		s.markFailedCount++
		return nil
	}
	return fmt.Errorf("diagram %s not found", diagram.ID)
}

func (s *fakeMermaidBackfillStore) FindDiagramProjectID(ctx context.Context, diagramID uuid.UUID) (uuid.UUID, bool, error) {
	id, ok := s.projectIDs[diagramID]
	return id, ok, nil
}

type mapProjectEvidenceLoader struct {
	evidence map[uuid.UUID]ProjectEvidence
}

func (l mapProjectEvidenceLoader) LoadProjectEvidence(ctx context.Context, projectID uuid.UUID) (ProjectEvidence, error) {
	e, ok := l.evidence[projectID]
	if !ok {
		return ProjectEvidence{}, fmt.Errorf("missing evidence for project %s", projectID)
	}
	return e, nil
}
