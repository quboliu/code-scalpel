package observability

import (
	"context"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// 时序聚合（task 202607050155-console-monitor-redesign）：给 Monitor/TACK 仪表盘
// 的趋势图供数。按天分桶在 Go 侧完成（窗口数据量小、SQL 方言零依赖、可单测）。
// series 以 key 寻址，前端指标注册表按 key 消费——后续新增指标 = 追加一个 series。

const (
	timeseriesDefaultDays = 14
	timeseriesMinDays     = 7
	timeseriesMaxDays     = 60
)

type TimeseriesSeries struct {
	Key    string    `json:"key"`
	Label  string    `json:"label"`
	Unit   string    `json:"unit,omitempty"`
	Points []float64 `json:"points"`
}

type TimeseriesResponse struct {
	GeneratedAt string             `json:"generated_at"`
	Days        []string           `json:"days"`
	Series      []TimeseriesSeries `json:"series"`
}

// Timeseries aggregates daily buckets for the last N days (inclusive of today).
// Timeseries 按调用者可见范围聚合（体检发现原实现全局聚合，任何登录账号
// 可见全站 tokens/吞吐——数据隔离缺陷，与 overview 的 Visible 语义对齐）。
func (s *Service) Timeseries(ctx context.Context, userID uuid.UUID, days int) (*TimeseriesResponse, error) {
	if days <= 0 {
		days = timeseriesDefaultDays
	}
	if days < timeseriesMinDays {
		days = timeseriesMinDays
	}
	if days > timeseriesMaxDays {
		days = timeseriesMaxDays
	}
	now := time.Now().UTC()
	start := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC).AddDate(0, 0, -(days - 1))

	dayKeys := make([]string, days)
	dayIndex := make(map[string]int, days)
	for i := 0; i < days; i++ {
		key := start.AddDate(0, 0, i).Format("2006-01-02")
		dayKeys[i] = key
		dayIndex[key] = i
	}
	newPoints := func() []float64 { return make([]float64, days) }
	bucket := func(points []float64, at time.Time, v float64) {
		if idx, ok := dayIndex[at.UTC().Format("2006-01-02")]; ok {
			points[idx] += v
		}
	}
	isFailed := func(status string) bool {
		return status == "failed" || status == "timeout" || status == "error"
	}

	sessTotal, sessFailed := newPoints(), newPoints()
	tokens := newPoints()
	sessions, err := s.repo.ListAgentSessionsSince(ctx, userID, start)
	if err != nil {
		return nil, err
	}
	for _, row := range sessions {
		bucket(sessTotal, row.CreatedAt, 1)
		if isFailed(row.Status) {
			bucket(sessFailed, row.CreatedAt, 1)
		}
		bucket(tokens, row.CreatedAt, float64(row.TotalPromptTokens+row.TotalCompletionTokens))
	}

	jobsTotal, jobsFailed := newPoints(), newPoints()
	jobs, err := s.repo.ListJobsSince(ctx, userID, start)
	if err != nil {
		return nil, err
	}
	for _, row := range jobs {
		bucket(jobsTotal, row.CreatedAt, 1)
		if isFailed(row.Status) {
			bucket(jobsFailed, row.CreatedAt, 1)
		}
	}

	routineTotal, routineFailed := newPoints(), newPoints()
	runs, err := s.repo.ListRoutineRunsSince(ctx, userID, start)
	if err != nil {
		return nil, err
	}
	for _, row := range runs {
		bucket(routineTotal, row.CreatedAt, 1)
		if isFailed(row.Status) {
			bucket(routineFailed, row.CreatedAt, 1)
		}
	}

	generationTotal := newPoints()
	gens, err := s.repo.ListGenerationRunsSince(ctx, userID, start)
	if err != nil {
		return nil, err
	}
	for _, row := range gens {
		bucket(generationTotal, row.CreatedAt, 1)
	}

	return &TimeseriesResponse{
		GeneratedAt: now.Format(time.RFC3339),
		Days:        dayKeys,
		Series: []TimeseriesSeries{
			{Key: "sessions.total", Label: "Agent sessions", Points: sessTotal},
			{Key: "sessions.failed", Label: "Failed sessions", Points: sessFailed},
			{Key: "jobs.total", Label: "Analysis jobs", Points: jobsTotal},
			{Key: "jobs.failed", Label: "Failed jobs", Points: jobsFailed},
			{Key: "routine_runs.total", Label: "Routine runs", Points: routineTotal},
			{Key: "routine_runs.failed", Label: "Failed routine runs", Points: routineFailed},
			{Key: "generation.total", Label: "Generation runs", Points: generationTotal},
			{Key: "tokens.total", Label: "Tokens", Unit: "tokens", Points: tokens},
		},
	}, nil
}

// GetTimeseries handles GET /observability/timeseries?days=N.
func (h *Handler) GetTimeseries(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	days, _ := strconv.Atoi(c.DefaultQuery("days", strconv.Itoa(timeseriesDefaultDays)))
	resp, err := h.service.Timeseries(c.Request.Context(), userID, days)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to aggregate timeseries"})
		return
	}
	c.JSON(http.StatusOK, resp)
}
