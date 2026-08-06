package artifact

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	memstore "github.com/quboliu/code-scalpel/backend/pkg/memory"
)

type ConclusionMemoryWriter struct {
	db     *gorm.DB
	memory *memstore.Store
}

func NewConclusionMemoryWriter(db *gorm.DB, memory *memstore.Store) *ConclusionMemoryWriter {
	return &ConclusionMemoryWriter{db: db, memory: memory}
}

func (w *ConclusionMemoryWriter) WriteIfComplete(ctx context.Context, projectID uuid.UUID, analysisVersion string) (bool, error) {
	if w == nil || w.db == nil || w.memory == nil {
		return false, nil
	}
	if projectID == uuid.Nil || strings.TrimSpace(analysisVersion) == "" {
		return false, fmt.Errorf("project_id and analysis_version are required")
	}

	var runs []models.ArtifactRun
	if err := w.db.WithContext(ctx).
		Where("project_id = ? AND analysis_version = ?", projectID, analysisVersion).
		Find(&runs).Error; err != nil {
		return false, fmt.Errorf("list artifact runs: %w", err)
	}
	byTrack := make(map[models.ArtifactTrack]models.ArtifactRun, len(runs))
	for i := range runs {
		run := runs[i]
		byTrack[run.Track] = run
	}
	for _, track := range AllTracks {
		run, ok := byTrack[track]
		if !ok || run.Status != models.ArtifactRunStatusSucceeded {
			return false, nil
		}
	}

	var project models.Project
	if err := w.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return false, fmt.Errorf("load project owner: %w", err)
	}
	key := artifactConclusionKey(projectID, analysisVersion)
	exists, err := w.conclusionExists(ctx, project.OwnerID, projectID, key)
	if err != nil {
		return false, err
	}
	if exists {
		return false, nil
	}

	content, metaTracks := renderConclusionMemory(analysisVersion, byTrack)
	_, err = w.memory.Save(ctx, memstore.Memory{
		Scope:     memstore.ScopeProject,
		OwnerID:   project.OwnerID,
		ProjectID: &projectID,
		Kind:      memstore.KindConclusion,
		Title:     "产物流水线结论：" + analysisVersion,
		Content:   content,
		Source:    memstore.SourceAuto,
		Meta: map[string]any{
			"source":                  "artifact_pipeline",
			"artifact_conclusion_key": key,
			"analysis_version":        analysisVersion,
			"tracks":                  metaTracks,
		},
	})
	if err != nil {
		return false, fmt.Errorf("save artifact conclusion memory: %w", err)
	}
	return true, nil
}

func (w *ConclusionMemoryWriter) conclusionExists(ctx context.Context, ownerID, projectID uuid.UUID, key string) (bool, error) {
	where, args := conclusionKeyWhere(w.db, key)
	args = append([]any{ownerID, projectID, string(memstore.KindConclusion), string(memstore.SourceAuto)}, args...)
	var count int64
	err := w.db.WithContext(ctx).Model(&models.Memory{}).
		Where("owner_id = ? AND project_id = ? AND kind = ? AND source = ?", args[:4]...).
		Where(where, args[4:]...).
		Count(&count).Error
	if err != nil {
		return false, fmt.Errorf("check artifact conclusion memory: %w", err)
	}
	return count > 0, nil
}

func renderConclusionMemory(analysisVersion string, byTrack map[models.ArtifactTrack]models.ArtifactRun) (string, map[string]any) {
	var b strings.Builder
	fmt.Fprintf(&b, "分析版本：%s\n", analysisVersion)
	b.WriteString("四轨产物均已成功完成。\n\n")
	metaTracks := map[string]any{}
	for _, track := range AllTracks {
		run := byTrack[track]
		meta := parseArtifactMeta(run.ArtifactMeta)
		counts := keyCountsForTrack(track, run, meta)
		sort.Strings(counts)
		fmt.Fprintf(&b, "- %s：version=%s", track, analysisVersion)
		for _, count := range counts {
			fmt.Fprintf(&b, "，%s", count)
		}
		b.WriteString("\n")
		metaTracks[string(track)] = map[string]any{
			"artifact_run_id": run.ID.String(),
			"status":          string(run.Status),
			"counts":          counts,
		}
	}
	return b.String(), metaTracks
}

func keyCountsForTrack(track models.ArtifactTrack, run models.ArtifactRun, meta map[string]any) []string {
	switch track {
	case models.ArtifactTrackLexicon:
		return []string{
			fmt.Sprintf("term_count=%d", intFromMeta(meta, "term_count", run.LexiconTermCount)),
			fmt.Sprintf("concept_count=%d", intFromMeta(meta, "concept_count", 0)),
			fmt.Sprintf("symbol_count=%d", intFromMeta(meta, "symbol_count", 0)),
		}
	case models.ArtifactTrackEnrich:
		counts := []string{
			fmt.Sprintf("embedded_count=%d", intFromMeta(meta, "embedded_count", 0)),
			fmt.Sprintf("page_count=%d", intFromMeta(meta, "page_count", 0)),
		}
		if fidelity := stringFromMeta(meta, "fidelity"); fidelity != "" {
			counts = append(counts, "fidelity="+fidelity)
		}
		if partial, ok := boolFromMeta(meta, "partial"); ok {
			counts = append(counts, fmt.Sprintf("partial=%t", partial))
		}
		return counts
	case models.ArtifactTrackProfile, models.ArtifactTrackDiagram:
		if run.SpaceItemID != nil {
			return []string{"space_item_id=" + run.SpaceItemID.String()}
		}
		return []string{"space_item_id="}
	default:
		return nil
	}
}

func parseArtifactMeta(raw string) map[string]any {
	out := map[string]any{}
	_ = json.Unmarshal([]byte(raw), &out)
	return out
}

func intFromMeta(meta map[string]any, key string, fallback int) int {
	switch v := meta[key].(type) {
	case int:
		return v
	case int64:
		return int(v)
	case float64:
		return int(v)
	case json.Number:
		n, _ := v.Int64()
		return int(n)
	default:
		return fallback
	}
}

func stringFromMeta(meta map[string]any, key string) string {
	if v, ok := meta[key].(string); ok {
		return v
	}
	return ""
}

func boolFromMeta(meta map[string]any, key string) (bool, bool) {
	if v, ok := meta[key].(bool); ok {
		return v, true
	}
	return false, false
}

func artifactConclusionKey(projectID uuid.UUID, analysisVersion string) string {
	return projectID.String() + "/" + analysisVersion
}

func conclusionKeyWhere(db *gorm.DB, key string) (string, []any) {
	if db != nil && db.Name() == "postgres" {
		return "meta->>'artifact_conclusion_key' = ?", []any{key}
	}
	return "meta LIKE ?", []any{"%\"artifact_conclusion_key\":\"" + key + "\"%"}
}
