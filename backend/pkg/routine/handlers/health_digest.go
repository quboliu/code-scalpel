package handlers

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
)

type HealthDigest struct{}

var _ routine.Handler = (*HealthDigest)(nil)

func (h *HealthDigest) Key() string   { return "health_digest" }
func (h *HealthDigest) Title() string { return "健康巡检摘要" }
func (h *HealthDigest) Description() string {
	return "汇总近 24 小时 artifact、routine、hook 执行成败计数，生成晨间待审摘要。"
}

func (h *HealthDigest) ParamsSchema() []routine.ParamSpec {
	return []routine.ParamSpec{
		{Name: "window_hours", Type: "integer", Required: false, Description: "回看小时数（默认 24）"},
	}
}

func (h *HealthDigest) Run(ctx context.Context, deps routine.HandlerDeps, in routine.HandlerInput) (string, error) {
	if deps.DB == nil {
		return "", fmt.Errorf("health_digest: db not wired")
	}
	windowHours := intParam(in.Params, "window_hours", 24)
	if windowHours < 1 {
		windowHours = 24
	}
	since := time.Now().UTC().Add(-time.Duration(windowHours) * time.Hour)

	artifactCounts, err := groupedCounts(ctx, deps.DB.Model(&models.ArtifactRun{}).
		Where("updated_at >= ?", since), "status")
	if err != nil {
		return "", fmt.Errorf("count artifact runs: %w", err)
	}
	routineCounts, err := groupedCounts(ctx, deps.DB.Model(&models.RoutineRun{}).
		Where("created_at >= ?", since), "status")
	if err != nil {
		return "", fmt.Errorf("count routine runs: %w", err)
	}
	hookCounts, err := groupedCounts(ctx, deps.DB.Model(&models.Job{}).
		Where("job_type = ? AND created_at >= ?", models.JobTypeHookExecute, since), "status")
	if err != nil {
		return "", fmt.Errorf("count hook jobs: %w", err)
	}

	var b strings.Builder
	fmt.Fprintf(&b, "# 健康巡检摘要（近 %d 小时）\n\n", windowHours)
	writeCountSection(&b, "artifact_runs", artifactCounts)
	writeCountSection(&b, "routine_runs", routineCounts)
	writeCountSection(&b, "hook.execute jobs", hookCounts)
	return b.String(), nil
}

type statusCount struct {
	Status string
	N      int64
}

func groupedCounts(ctx context.Context, query *gorm.DB, column string) (map[string]int64, error) {
	var rows []statusCount
	if err := query.WithContext(ctx).
		Select(column + " AS status, count(*) AS n").
		Group(column).
		Scan(&rows).Error; err != nil {
		return nil, err
	}
	out := map[string]int64{}
	for _, row := range rows {
		out[row.Status] = row.N
	}
	return out, nil
}

func writeCountSection(b *strings.Builder, title string, counts map[string]int64) {
	fmt.Fprintf(b, "## %s\n\n", title)
	if len(counts) == 0 {
		b.WriteString("- 无执行记录\n\n")
		return
	}
	keys := make([]string, 0, len(counts))
	for key := range counts {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	for _, key := range keys {
		fmt.Fprintf(b, "- %s：%d\n", key, counts[key])
	}
	b.WriteString("\n")
}

func intParam(params map[string]any, key string, fallback int) int {
	if params == nil {
		return fallback
	}
	switch v := params[key].(type) {
	case int:
		return v
	case int64:
		return int(v)
	case float64:
		return int(v)
	default:
		return fallback
	}
}
