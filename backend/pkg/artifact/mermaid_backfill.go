package artifact

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const (
	MermaidBackfillActionValid                     = "valid"
	MermaidBackfillActionSalvaged                  = "salvaged"
	MermaidBackfillActionRegeneratedDeterministic  = "regenerated_deterministic"
	MermaidBackfillActionPlaceholder               = "placeholder"
	MermaidBackfillActionMarkedFailed              = "marked_failed"
	MermaidBackfillActionSkippedBackendUnavailable = "skipped_backend_unavailable"
)

type MermaidBackfillOptions struct {
	DryRun bool
}

type MermaidBackfillReport struct {
	DryRun                    bool                  `json:"dry_run"`
	Scanned                   int                   `json:"scanned"`
	AlreadyValid              int                   `json:"already_valid"`
	Salvaged                  int                   `json:"salvaged"`
	RegeneratedDeterministic  int                   `json:"regenerated_deterministic"`
	Placeholder               int                   `json:"placeholder"`
	MarkedFailed              int                   `json:"marked_failed"`
	SkippedBackendUnavailable int                   `json:"skipped_backend_unavailable"`
	Items                     []MermaidBackfillItem `json:"items,omitempty"`
}

type MermaidBackfillItem struct {
	ID     uuid.UUID `json:"id"`
	Name   string    `json:"name"`
	Action string    `json:"action"`
	Error  string    `json:"error,omitempty"`
	DryRun bool      `json:"dry_run,omitempty"`
}

type MermaidBackfillDiagram struct {
	ID              uuid.UUID
	Name            string
	Source          string
	OwnerID         uuid.UUID
	ThumbnailStatus models.DiagramThumbnailStatus
}

type MermaidBackfillStore interface {
	ListAIGeneratedMermaidDiagrams(ctx context.Context) ([]MermaidBackfillDiagram, error)
	UpdateDiagramSource(ctx context.Context, diagram MermaidBackfillDiagram, source string, reason string) error
	MarkDiagramFailed(ctx context.Context, diagram MermaidBackfillDiagram, reason string) error
	FindDiagramProjectID(ctx context.Context, diagramID uuid.UUID) (uuid.UUID, bool, error)
}

func BackfillArtifactMermaidDiagrams(ctx context.Context, store MermaidBackfillStore, evidenceLoader ProjectEvidenceLoader, opts MermaidBackfillOptions) (MermaidBackfillReport, error) {
	if store == nil {
		return MermaidBackfillReport{}, fmt.Errorf("mermaid backfill store is not configured")
	}
	rows, err := store.ListAIGeneratedMermaidDiagrams(ctx)
	if err != nil {
		return MermaidBackfillReport{}, fmt.Errorf("list ai-generated mermaid diagrams: %w", err)
	}

	report := MermaidBackfillReport{DryRun: opts.DryRun, Scanned: len(rows)}
	for _, row := range rows {
		status, vErr := validateMermaidForPublish(ctx, row.Source)
		switch status {
		case mermaidValidationAccepted:
			report.AlreadyValid++
			report.Items = append(report.Items, backfillItem(row, MermaidBackfillActionValid, "", opts.DryRun))
			continue
		case mermaidValidationSkippedUnavailable:
			report.SkippedBackendUnavailable++
			report.Items = append(report.Items, backfillItem(row, MermaidBackfillActionSkippedBackendUnavailable, "", opts.DryRun))
			continue
		}

		normalized := normalizeMermaidSource(row.Source, row.Name)
		if strings.TrimSpace(normalized) != strings.TrimSpace(row.Source) {
			status, err := validateMermaidForPublish(ctx, normalized)
			switch status {
			case mermaidValidationAccepted:
				action := MermaidBackfillActionSalvaged
				if strings.TrimSpace(row.Source) == "" {
					action = MermaidBackfillActionPlaceholder
				}
				if !opts.DryRun {
					if err := store.UpdateDiagramSource(ctx, row, normalized, action); err != nil {
						return report, fmt.Errorf("update salvaged diagram %s: %w", row.ID, err)
					}
				}
				if action == MermaidBackfillActionPlaceholder {
					report.Placeholder++
				} else {
					report.Salvaged++
				}
				report.Items = append(report.Items, backfillItem(row, action, "", opts.DryRun))
				continue
			case mermaidValidationSkippedUnavailable:
				report.SkippedBackendUnavailable++
				report.Items = append(report.Items, backfillItem(row, MermaidBackfillActionSkippedBackendUnavailable, "", opts.DryRun))
				continue
			default:
				vErr = err
			}
		}

		if source, ok, err := deterministicBackfillSource(ctx, store, evidenceLoader, row); err != nil {
			return report, fmt.Errorf("deterministic redraw diagram %s: %w", row.ID, err)
		} else if ok {
			if !opts.DryRun {
				if err := store.UpdateDiagramSource(ctx, row, source, MermaidBackfillActionRegeneratedDeterministic); err != nil {
					return report, fmt.Errorf("update deterministic diagram %s: %w", row.ID, err)
				}
			}
			report.RegeneratedDeterministic++
			report.Items = append(report.Items, backfillItem(row, MermaidBackfillActionRegeneratedDeterministic, "", opts.DryRun))
			continue
		}

		if !opts.DryRun {
			reason := "mermaid render validation failed"
			if vErr != nil {
				reason = vErr.Error()
			}
			if err := store.MarkDiagramFailed(ctx, row, reason); err != nil {
				return report, fmt.Errorf("mark failed diagram %s: %w", row.ID, err)
			}
		}
		report.MarkedFailed++
		errText := ""
		if vErr != nil {
			errText = vErr.Error()
		}
		report.Items = append(report.Items, backfillItem(row, MermaidBackfillActionMarkedFailed, errText, opts.DryRun))
	}
	return report, nil
}

func deterministicBackfillSource(ctx context.Context, store MermaidBackfillStore, evidenceLoader ProjectEvidenceLoader, row MermaidBackfillDiagram) (string, bool, error) {
	if evidenceLoader == nil {
		return "", false, nil
	}
	projectID, ok, err := store.FindDiagramProjectID(ctx, row.ID)
	if err != nil || !ok {
		return "", false, err
	}
	evidence, err := evidenceLoader.LoadProjectEvidence(ctx, projectID)
	if err != nil {
		return "", false, nil
	}
	diagram, ok := buildPackageGraphMermaid(evidence, defaultMermaidOptions())
	if !ok {
		return "", false, nil
	}
	source := normalizeMermaidSource(diagram.Block, row.Name)
	status, err := validateMermaidForPublish(ctx, source)
	if status == mermaidValidationAccepted {
		return source, true, nil
	}
	if status == mermaidValidationSkippedUnavailable {
		return "", false, nil
	}
	return "", false, err
}

func backfillItem(row MermaidBackfillDiagram, action, errText string, dryRun bool) MermaidBackfillItem {
	return MermaidBackfillItem{ID: row.ID, Name: row.Name, Action: action, Error: errText, DryRun: dryRun}
}

type GormMermaidBackfillStore struct {
	db *gorm.DB
}

func NewGormMermaidBackfillStore(db *gorm.DB) *GormMermaidBackfillStore {
	return &GormMermaidBackfillStore{db: db}
}

func (s *GormMermaidBackfillStore) ListAIGeneratedMermaidDiagrams(ctx context.Context) ([]MermaidBackfillDiagram, error) {
	if err := ensureDB(s.db); err != nil {
		return nil, err
	}
	var rows []models.DiagramSet
	if err := s.db.WithContext(ctx).
		Where("source_kind = ? AND LOWER(engine) = ?", models.DiagramSourceAIGenerated, "mermaid").
		Order("updated_at ASC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]MermaidBackfillDiagram, 0, len(rows))
	for i := range rows {
		row := rows[i]
		out = append(out, MermaidBackfillDiagram{
			ID:              row.ID,
			Name:            row.Name,
			Source:          row.Source,
			OwnerID:         row.OwnerID,
			ThumbnailStatus: row.ThumbnailStatus,
		})
	}
	return out, nil
}

func (s *GormMermaidBackfillStore) UpdateDiagramSource(ctx context.Context, diagram MermaidBackfillDiagram, source string, reason string) error {
	if err := ensureDB(s.db); err != nil {
		return err
	}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var locked models.DiagramSet
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&locked, "id = ?", diagram.ID).Error; err != nil {
			return err
		}
		if locked.SourceKind != models.DiagramSourceAIGenerated || !strings.EqualFold(locked.Engine, "mermaid") {
			return fmt.Errorf("diagram %s is not an ai_generated mermaid diagram", diagram.ID)
		}
		if strings.TrimSpace(locked.Source) == strings.TrimSpace(source) {
			return nil
		}

		var maxVersionNo int
		if err := tx.Model(&models.DiagramSetVersion{}).
			Where("diagram_set_id = ?", locked.ID).
			Select("COALESCE(MAX(version_no), 0)").
			Scan(&maxVersionNo).Error; err != nil {
			return err
		}
		nextVersionNo := maxVersionNo + 1
		if err := tx.Model(&models.DiagramSetVersion{}).
			Where("diagram_set_id = ?", locked.ID).
			Update("is_default", false).Error; err != nil {
			return err
		}

		version := models.DiagramSetVersion{
			DiagramSetID:      locked.ID,
			VersionNo:         nextVersionNo,
			Title:             "artifact diagram validation backfill",
			SystemPrompt:      "Code Scalpel artifact diagram validation backfill",
			InstructionPrompt: reason,
			ContentSchema:     "{}",
			TemplateBody:      source,
			ThemeConfig:       "{}",
			ValidationRules:   "{}",
			IsDefault:         true,
			CreatedBy:         &locked.OwnerID,
		}
		if err := tx.Create(&version).Error; err != nil {
			return err
		}
		if err := tx.Model(&models.DiagramSet{}).Where("id = ?", locked.ID).Updates(map[string]any{
			"source":            source,
			"latest_version_no": nextVersionNo,
			"thumbnail_status":  models.ThumbnailPending,
		}).Error; err != nil {
			return err
		}
		if err := tx.Model(&models.CodesetDiagramSet{}).Where("diagram_set_id = ?", locked.ID).Update("version_id", version.ID).Error; err != nil {
			return err
		}
		return nil
	})
}

func (s *GormMermaidBackfillStore) MarkDiagramFailed(ctx context.Context, diagram MermaidBackfillDiagram, reason string) error {
	if err := ensureDB(s.db); err != nil {
		return err
	}
	return s.db.WithContext(ctx).Model(&models.DiagramSet{}).
		Where("id = ? AND source_kind = ? AND LOWER(engine) = ?", diagram.ID, models.DiagramSourceAIGenerated, "mermaid").
		Where("thumbnail_status <> ?", models.ThumbnailFailed).
		Updates(map[string]any{"thumbnail_status": models.ThumbnailFailed}).Error
}

func (s *GormMermaidBackfillStore) FindDiagramProjectID(ctx context.Context, diagramID uuid.UUID) (uuid.UUID, bool, error) {
	if err := ensureDB(s.db); err != nil {
		return uuid.Nil, false, err
	}
	var binding models.CodesetDiagramSet
	err := s.db.WithContext(ctx).
		Where("diagram_set_id = ?", diagramID).
		Order("CASE WHEN binding_type = 'artifact' THEN 0 ELSE 1 END").
		Order("created_at DESC").
		First(&binding).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return uuid.Nil, false, nil
	}
	if err != nil {
		return uuid.Nil, false, err
	}
	return binding.ProjectID, true, nil
}
