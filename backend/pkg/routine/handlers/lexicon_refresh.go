package handlers

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/artifact"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
)

type LexiconRefresh struct{}

var _ routine.Handler = (*LexiconRefresh)(nil)

func (h *LexiconRefresh) Key() string   { return "lexicon_refresh" }
func (h *LexiconRefresh) Title() string { return "术语册刷新" }
func (h *LexiconRefresh) Description() string {
	return "对指定项目或全部已分析项目重派 lexicon 产物轨，刷新术语册导出。"
}

func (h *LexiconRefresh) ParamsSchema() []routine.ParamSpec {
	return []routine.ParamSpec{
		{Name: "project_id", Type: "string", Required: false, Description: "指定项目 ID；为空时刷新全部已分析项目的最新分析版本"},
		{Name: "analysis_version", Type: "string", Required: false, Description: "指定分析版本；为空时选择项目最新 artifact run 版本"},
	}
}

func (h *LexiconRefresh) Run(ctx context.Context, deps routine.HandlerDeps, in routine.HandlerInput) (string, error) {
	if deps.DB == nil {
		return "", fmt.Errorf("lexicon_refresh: db not wired")
	}
	targets, err := lexiconRefreshTargets(ctx, deps.DB, in.Params)
	if err != nil {
		return "", err
	}
	if len(targets) == 0 {
		return "未找到可刷新的已分析项目。", nil
	}

	orchestrator := artifact.NewOrchestrator(deps.DB, nil)
	dispatched := 0
	for _, target := range targets {
		_, didDispatch, err := orchestrator.RerunTrack(ctx, target.ProjectID, target.AnalysisVersion, models.ArtifactTrackLexicon)
		if err != nil {
			return "", fmt.Errorf("重派项目 %s 版本 %s: %w", target.ProjectID, target.AnalysisVersion, err)
		}
		if didDispatch {
			dispatched++
		}
	}
	return fmt.Sprintf("术语册刷新已重派：%d/%d 个项目版本。", dispatched, len(targets)), nil
}

type lexiconTarget struct {
	ProjectID       uuid.UUID
	AnalysisVersion string
}

func lexiconRefreshTargets(ctx context.Context, db *gorm.DB, params map[string]any) ([]lexiconTarget, error) {
	projectID, hasProject, err := uuidFromParam(params, "project_id")
	if err != nil {
		return nil, err
	}
	version := strings.TrimSpace(stringParam(params, "analysis_version"))
	if hasProject {
		if version == "" {
			latest, err := latestAnalysisVersion(ctx, db, projectID)
			if err != nil {
				return nil, err
			}
			version = latest
		}
		if version == "" {
			return nil, nil
		}
		return []lexiconTarget{{ProjectID: projectID, AnalysisVersion: version}}, nil
	}

	var runs []models.ArtifactRun
	if err := db.WithContext(ctx).
		Order("project_id ASC, created_at DESC").
		Find(&runs).Error; err != nil {
		return nil, fmt.Errorf("list artifact runs: %w", err)
	}
	seen := map[uuid.UUID]bool{}
	targets := []lexiconTarget{}
	for i := range runs {
		run := runs[i]
		if seen[run.ProjectID] || run.AnalysisVersion == "" {
			continue
		}
		seen[run.ProjectID] = true
		targets = append(targets, lexiconTarget{ProjectID: run.ProjectID, AnalysisVersion: run.AnalysisVersion})
	}
	return targets, nil
}

func latestAnalysisVersion(ctx context.Context, db *gorm.DB, projectID uuid.UUID) (string, error) {
	var run models.ArtifactRun
	if err := db.WithContext(ctx).
		Where("project_id = ?", projectID).
		Order("created_at DESC").
		First(&run).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return "", nil
		}
		return "", fmt.Errorf("load latest artifact run: %w", err)
	}
	return run.AnalysisVersion, nil
}

func uuidFromParam(params map[string]any, key string) (uuid.UUID, bool, error) {
	raw := strings.TrimSpace(stringParam(params, key))
	if raw == "" {
		return uuid.Nil, false, nil
	}
	id, err := uuid.Parse(raw)
	if err != nil || id == uuid.Nil {
		return uuid.Nil, false, fmt.Errorf("%s is not a valid uuid", key)
	}
	return id, true, nil
}

func stringParam(params map[string]any, key string) string {
	if params == nil {
		return ""
	}
	raw, ok := params[key]
	if !ok || raw == nil {
		return ""
	}
	switch v := raw.(type) {
	case string:
		return v
	default:
		return fmt.Sprint(v)
	}
}
