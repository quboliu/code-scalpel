package observability

import (
	"context"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/quboliu/code-scalpel/backend/internal/models"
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
func (s *Service) Timeseries(ctx context.Context, days int) (*TimeseriesResponse, error) {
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
	var sessions []struct {
		CreatedAt             time.Time
		Status                string
		TotalPromptTokens     int
		TotalCompletionTokens int
	}
	if err := s.db.WithContext(ctx).Model(&models.AgentSession{}).
		Select("created_at, status, total_prompt_tokens, total_completion_tokens").
		Where("created_at >= ?", start).Find(&sessions).Error; err != nil {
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
	var jobs []struct {
		CreatedAt time.Time
		Status    string
	}
	if err := s.db.WithContext(ctx).Model(&models.Job{}).
		Select("created_at, status").Where("created_at >= ?", start).Find(&jobs).Error; err != nil {
		return nil, err
	}
	for _, row := range jobs {
		bucket(jobsTotal, row.CreatedAt, 1)
		if isFailed(row.Status) {
			bucket(jobsFailed, row.CreatedAt, 1)
		}
	}

	routineTotal, routineFailed := newPoints(), newPoints()
	var runs []struct {
		CreatedAt time.Time
		Status    string
	}
	if err := s.db.WithContext(ctx).Model(&models.RoutineRun{}).
		Select("created_at, status").Where("created_at >= ?", start).Find(&runs).Error; err != nil {
		return nil, err
	}
	for _, row := range runs {
		bucket(routineTotal, row.CreatedAt, 1)
		if isFailed(row.Status) {
			bucket(routineFailed, row.CreatedAt, 1)
		}
	}

	generationTotal := newPoints()
	var gens []struct {
		CreatedAt time.Time
	}
	if err := s.db.WithContext(ctx).Model(&models.GenerationRun{}).
		Select("created_at").Where("created_at >= ?", start).Find(&gens).Error; err != nil {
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
	days, _ := strconv.Atoi(c.DefaultQuery("days", strconv.Itoa(timeseriesDefaultDays)))
	resp, err := h.service.Timeseries(c.Request.Context(), days)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to aggregate timeseries"})
		return
	}
	c.JSON(http.StatusOK, resp)
}
