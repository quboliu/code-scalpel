package doccreation

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type diagramReference struct {
	ID              string
	Name            string
	Engine          string
	Source          string
	SourceKind      string
	LatestVersionNo int
}

func (s *Service) validateDiagramSetIDsWithRepo(repo Repository, userID uuid.UUID, raw []string) ([]string, error) {
	if len(raw) == 0 {
		return []string{}, nil
	}
	out := make([]string, 0, len(raw))
	seen := make(map[string]struct{}, len(raw))
	for _, value := range raw {
		diagramSetID, err := uuid.Parse(strings.TrimSpace(value))
		if err != nil {
			return nil, ErrInvalidRequest
		}
		key := diagramSetID.String()
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}

		count, err := repo.CountVisibleDiagramSet(context.Background(), diagramSetID, userID)
		if err != nil {
			return nil, err
		}
		if count == 0 {
			return nil, ErrDiagramSetNotFound
		}
		out = append(out, key)
	}
	return out, nil
}

func (s *Service) findDiagramReferencesWithRepo(repo Repository, userID uuid.UUID, raw []string) ([]diagramReference, error) {
	ids, err := s.validateDiagramSetIDsWithRepo(repo, userID, raw)
	if err != nil {
		return nil, err
	}
	refs := make([]diagramReference, 0, len(ids))
	for _, id := range ids {
		diagramSetID, err := uuid.Parse(id)
		if err != nil {
			return nil, ErrInvalidRequest
		}
		row, err := repo.FindVisibleDiagramSetSummary(context.Background(), diagramSetID, userID)
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, ErrDiagramSetNotFound
			}
			return nil, err
		}
		refs = append(refs, diagramReference{
			ID:              row.ID.String(),
			Name:            row.Name,
			Engine:          row.Engine,
			Source:          row.Source,
			SourceKind:      string(row.SourceKind),
			LatestVersionNo: row.LatestVersionNo,
		})
	}
	return refs, nil
}

func diagramReferenceIDs(diagramRefs []diagramReference) []string {
	if len(diagramRefs) == 0 {
		return []string{}
	}
	out := make([]string, 0, len(diagramRefs))
	for _, ref := range diagramRefs {
		if strings.TrimSpace(ref.ID) != "" {
			out = append(out, ref.ID)
		}
	}
	return out
}

func diagramUsagesForDiagramReferences(diagramRefs []diagramReference) []map[string]any {
	if len(diagramRefs) == 0 {
		return []map[string]any{}
	}
	usages := make([]map[string]any, 0, len(diagramRefs))
	for _, ref := range diagramRefs {
		usages = append(usages, map[string]any{
			"diagram_set_id":    ref.ID,
			"role":              "template_reference",
			"name":              ref.Name,
			"engine":            ref.Engine,
			"source_kind":       ref.SourceKind,
			"latest_version_no": ref.LatestVersionNo,
		})
	}
	return usages
}
