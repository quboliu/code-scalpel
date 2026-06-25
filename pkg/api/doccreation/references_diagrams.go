package doccreation

import (
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

type diagramReference struct {
	ID              string
	Name            string
	Engine          string
	Source          string
	SourceKind      string
	LatestVersionNo int
}

func (s *Service) validateDiagramSetIDsWithDB(db *gorm.DB, userID uuid.UUID, raw []string) ([]string, error) {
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

		var count int64
		err = db.Model(&models.DiagramSet{}).
			Where("id = ?", diagramSetID).
			Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
			Count(&count).Error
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

func (s *Service) findDiagramReferencesWithDB(db *gorm.DB, userID uuid.UUID, raw []string) ([]diagramReference, error) {
	ids, err := s.validateDiagramSetIDsWithDB(db, userID, raw)
	if err != nil {
		return nil, err
	}
	refs := make([]diagramReference, 0, len(ids))
	for _, id := range ids {
		diagramSetID, err := uuid.Parse(id)
		if err != nil {
			return nil, ErrInvalidRequest
		}
		var row models.DiagramSet
		err = db.Select("id", "name", "engine", "source", "source_kind", "latest_version_no").
			Where("id = ?", diagramSetID).
			Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
			First(&row).Error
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
