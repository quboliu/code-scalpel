package observability

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	neo4jClient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	s3Client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const stalledThreshold = 15 * time.Minute

// Service aggregates observability data for the dashboard.
type Service struct {
	db          *gorm.DB
	cfg         config.ObservabilityConfig
	neo4jClient *neo4jClient.Client
	s3Client    *s3Client.Client
	httpClient  *http.Client
}

// NewService creates a new observability service.
func NewService(db *gorm.DB, cfg config.ObservabilityConfig, neo4j *neo4jClient.Client, s3 *s3Client.Client) *Service {
	return &Service{
		db:          db,
		cfg:         cfg,
		neo4jClient: neo4j,
		s3Client:    s3,
		httpClient: &http.Client{
			Timeout: 5 * time.Second,
		},
	}
}

// GetOverview returns a dashboard-friendly observability snapshot.
func (s *Service) GetOverview(ctx context.Context, userID uuid.UUID) (*OverviewResponse, error) {
	summary, jobs, err := s.collectJobData(ctx, userID)
	if err != nil {
		return nil, err
	}

	projectsTotal, err := s.countProjects(ctx, userID)
	if err != nil {
		return nil, err
	}
	summary.ProjectsTotal = projectsTotal

	services := s.collectServiceStatuses(ctx)
	metrics := s.collectMetricSnapshots(ctx)
	workerPools := s.collectWorkerPools(ctx)

	return &OverviewResponse{
		GeneratedAt: time.Now().UTC().Format(time.RFC3339),
		Summary:     summary,
		Services:    services,
		Metrics:     metrics,
		WorkerPools: workerPools,
		Jobs:        jobs,
		Links: []QuickLink{
			{
				Label:       "Prometheus",
				URL:         s.cfg.PrometheusPublicURL,
				Description: "Open raw metric explorer and target status",
			},
			{
				Label:       "Grafana",
				URL:         s.cfg.GrafanaPublicURL,
				Description: "Open dashboards for historical trend views",
			},
			{
				Label:       "Neo4j Browser",
				URL:         s.cfg.Neo4jBrowserURL,
				Description: "Inspect graph data and run Cypher queries",
			},
			{
				Label:       "MinIO Console",
				URL:         s.cfg.MinIOConsoleURL,
				Description: "Inspect uploaded source archives and objects",
			},
		},
	}, nil
}

func (s *Service) collectWorkerPools(ctx context.Context) []WorkerPoolSnapshot {
	languages := []string{"go", "java", "rust"}
	result := make([]WorkerPoolSnapshot, 0, len(languages))

	for _, language := range languages {
		poolSize, okPool := s.queryPrometheusScalar(ctx, fmt.Sprintf(`sum(codescalpel_worker_pool_size{language="%s"})`, language))
		busy, okBusy := s.queryPrometheusScalar(ctx, fmt.Sprintf(`sum(codescalpel_worker_pool_busy{language="%s"})`, language))
		target, okTarget := s.queryPrometheusScalar(ctx, fmt.Sprintf(`sum(codescalpel_worker_pool_target{language="%s"})`, language))
		queueDepth, okQueue := s.queryPrometheusScalar(ctx, fmt.Sprintf(`sum(codescalpel_worker_job_queue_depth{language="%s"})`, language))

		result = append(result, WorkerPoolSnapshot{
			Language:   language,
			PoolSize:   poolSize,
			Busy:       busy,
			Target:     target,
			QueueDepth: queueDepth,
			Available:  okPool && okBusy && okTarget && okQueue,
		})
	}

	return result
}

func (s *Service) countProjects(ctx context.Context, userID uuid.UUID) (int64, error) {
	var total int64
	if err := s.db.WithContext(ctx).
		Model(&models.Project{}).
		Where("owner_id = ? OR visibility = ?", userID, models.VisibilityPublic).
		Distinct("id").
		Count(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

func (s *Service) collectJobData(ctx context.Context, userID uuid.UUID) (Summary, JobSection, error) {
	var jobs []models.Job
	err := s.db.WithContext(ctx).
		Model(&models.Job{}).
		Joins("JOIN projects ON projects.id = jobs.project_id").
		Where("projects.owner_id = ? OR projects.visibility = ?", userID, models.VisibilityPublic).
		Preload("Project").
		Order("jobs.created_at DESC").
		Find(&jobs).Error
	if err != nil {
		return Summary{}, JobSection{}, err
	}

	summary := Summary{}
	statusCounts := map[string]int64{}
	languageCounts := map[string]int64{}
	recent := make([]ObservedJob, 0, min(12, len(jobs)))
	stalled := make([]ObservedJob, 0)
	activeLanguages := map[string]struct{}{}

	now := time.Now()
	for idx := range jobs {
		job := jobs[idx]
		status := string(job.Status)
		languageCounts[job.Language]++
		statusCounts[status]++
		activeLanguages[job.Language] = struct{}{}

		switch job.Status {
		case models.JobStatusPending:
			summary.PendingJobs++
			if now.Sub(job.CreatedAt) > stalledThreshold {
				stalled = append(stalled, toObservedJob(job))
			}
		case models.JobStatusProcessing:
			summary.ProcessingJobs++
			if job.StartedAt != nil && now.Sub(*job.StartedAt) > stalledThreshold {
				stalled = append(stalled, toObservedJob(job))
			}
		case models.JobStatusSuccess:
			summary.SuccessJobs++
		case models.JobStatusFailed:
			summary.FailedJobs++
		case models.JobStatusTimeout:
			summary.TimeoutJobs++
		}

		if len(recent) < 12 {
			recent = append(recent, toObservedJob(job))
		}
	}

	summary.JobsTotal = int64(len(jobs))
	summary.StalledJobs = int64(len(stalled))
	summary.ActiveLanguages = len(activeLanguages)

	return summary, JobSection{
		ByStatus:   mapCounts(statusCounts),
		ByLanguage: mapCounts(languageCounts),
		Recent:     recent,
		Stalled:    stalled,
	}, nil
}

func toObservedJob(job models.Job) ObservedJob {
	observed := ObservedJob{
		ID:           job.ID.String(),
		ProjectID:    job.ProjectID.String(),
		ProjectName:  job.Project.Name,
		Status:       string(job.Status),
		Language:     job.Language,
		Progress:     job.Progress,
		Attempts:     job.Attempts,
		ErrorMessage: job.ErrorMessage,
		CreatedAt:    job.CreatedAt.UTC().Format(time.RFC3339),
	}
	if job.StartedAt != nil {
		started := job.StartedAt.UTC().Format(time.RFC3339)
		observed.StartedAt = &started
	}
	if job.CompletedAt != nil {
		completed := job.CompletedAt.UTC().Format(time.RFC3339)
		observed.CompletedAt = &completed
	}
	return observed
}

func mapCounts(values map[string]int64) []StatusCount {
	result := make([]StatusCount, 0, len(values))
	for key, count := range values {
		result = append(result, StatusCount{Key: key, Count: count})
	}
	sort.Slice(result, func(i, j int) bool {
		if result[i].Count == result[j].Count {
			return result[i].Key < result[j].Key
		}
		return result[i].Count > result[j].Count
	})
	return result
}

func (s *Service) collectServiceStatuses(ctx context.Context) []ServiceStatus {
	statuses := []ServiceStatus{
		{Key: "api", Name: "API Server", Status: "up", Detail: "Current request served by API server"},
	}

	statuses = append(statuses, s.checkPostgres(ctx))
	statuses = append(statuses, s.checkNeo4j(ctx))
	statuses = append(statuses, s.checkMinIO(ctx))
	statuses = append(statuses, s.checkPrometheus(ctx))

	return statuses
}

func (s *Service) checkPostgres(ctx context.Context) ServiceStatus {
	sqlDB, err := s.db.DB()
	if err != nil {
		return ServiceStatus{Key: "postgres", Name: "PostgreSQL", Status: "down", Detail: err.Error()}
	}
	if err := sqlDB.PingContext(ctx); err != nil {
		return ServiceStatus{Key: "postgres", Name: "PostgreSQL", Status: "down", Detail: err.Error()}
	}
	return ServiceStatus{Key: "postgres", Name: "PostgreSQL", Status: "up", Detail: "Business database reachable"}
}

func (s *Service) checkNeo4j(ctx context.Context) ServiceStatus {
	if s.neo4jClient == nil {
		return ServiceStatus{Key: "neo4j", Name: "Neo4j", Status: "unknown", Detail: "Client disabled"}
	}
	if err := s.neo4jClient.Ping(ctx); err != nil {
		return ServiceStatus{Key: "neo4j", Name: "Neo4j", Status: "down", Detail: err.Error(), URL: s.cfg.Neo4jBrowserURL}
	}
	return ServiceStatus{Key: "neo4j", Name: "Neo4j", Status: "up", Detail: "Graph database reachable", URL: s.cfg.Neo4jBrowserURL}
}

func (s *Service) checkMinIO(ctx context.Context) ServiceStatus {
	if s.s3Client == nil {
		return ServiceStatus{Key: "minio", Name: "MinIO/S3", Status: "unknown", Detail: "Client disabled"}
	}
	exists, err := s.s3Client.BucketExists(ctx)
	if err != nil {
		return ServiceStatus{Key: "minio", Name: "MinIO/S3", Status: "down", Detail: err.Error(), URL: s.cfg.MinIOConsoleURL}
	}
	if !exists {
		return ServiceStatus{Key: "minio", Name: "MinIO/S3", Status: "degraded", Detail: "Bucket missing", URL: s.cfg.MinIOConsoleURL}
	}
	return ServiceStatus{Key: "minio", Name: "MinIO/S3", Status: "up", Detail: "Bucket reachable", URL: s.cfg.MinIOConsoleURL}
}

func (s *Service) checkPrometheus(ctx context.Context) ServiceStatus {
	if strings.TrimSpace(s.cfg.PrometheusURL) == "" {
		return ServiceStatus{Key: "prometheus", Name: "Prometheus", Status: "unknown", Detail: "URL not configured", URL: s.cfg.PrometheusPublicURL}
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(s.cfg.PrometheusURL, "/")+"/-/ready", nil)
	if err != nil {
		return ServiceStatus{Key: "prometheus", Name: "Prometheus", Status: "down", Detail: err.Error(), URL: s.cfg.PrometheusPublicURL}
	}
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return ServiceStatus{Key: "prometheus", Name: "Prometheus", Status: "down", Detail: err.Error(), URL: s.cfg.PrometheusPublicURL}
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return ServiceStatus{Key: "prometheus", Name: "Prometheus", Status: "degraded", Detail: resp.Status, URL: s.cfg.PrometheusPublicURL}
	}
	return ServiceStatus{Key: "prometheus", Name: "Prometheus", Status: "up", Detail: "Metrics backend ready", URL: s.cfg.PrometheusPublicURL}
}

func (s *Service) collectMetricSnapshots(ctx context.Context) []MetricSnapshot {
	queries := []MetricSnapshot{
		{Key: "http_rps", Label: "API request rate", Unit: "req/s", Query: "sum(rate(codescalpel_http_requests_total[5m]))"},
		{Key: "http_p95", Label: "API p95 latency", Unit: "s", Query: "histogram_quantile(0.95, sum(rate(codescalpel_http_request_duration_seconds_bucket[5m])) by (le))"},
		{Key: "http_inflight", Label: "HTTP in-flight", Unit: "req", Query: "codescalpel_http_requests_in_flight"},
		{Key: "jobs_in_progress", Label: "Worker jobs in progress", Unit: "jobs", Query: "sum(codescalpel_worker_jobs_in_progress)"},
		{Key: "queue_depth", Label: "Queue depth", Unit: "jobs", Query: "sum(codescalpel_worker_job_queue_depth)"},
		{Key: "job_success_1h", Label: "Successful jobs (1h)", Unit: "jobs", Query: "sum(increase(codescalpel_worker_jobs_processed_total{status=\"success\"}[1h]))"},
		{Key: "job_failed_1h", Label: "Failed jobs (1h)", Unit: "jobs", Query: "sum(increase(codescalpel_worker_jobs_processed_total{status=\"failed\"}[1h]))"},
		{Key: "graph_nodes", Label: "Graph nodes written", Unit: "nodes", Query: "sum(codescalpel_graph_nodes_written_total)"},
		{Key: "graph_edges", Label: "Graph edges written", Unit: "edges", Query: "sum(codescalpel_graph_edges_written_total)"},
	}

	for idx := range queries {
		value, available := s.queryPrometheusScalar(ctx, queries[idx].Query)
		queries[idx].Value = value
		queries[idx].Available = available
	}

	return queries
}

func (s *Service) queryPrometheusScalar(ctx context.Context, expr string) (float64, bool) {
	if strings.TrimSpace(s.cfg.PrometheusURL) == "" {
		return 0, false
	}

	base := strings.TrimRight(s.cfg.PrometheusURL, "/") + "/api/v1/query"
	queryURL := base + "?query=" + url.QueryEscape(expr)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, queryURL, nil)
	if err != nil {
		return 0, false
	}

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return 0, false
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return 0, false
	}

	var promResp struct {
		Status string `json:"status"`
		Data   struct {
			ResultType string `json:"resultType"`
			Result     []struct {
				Value []any `json:"value"`
			} `json:"result"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&promResp); err != nil {
		return 0, false
	}
	if promResp.Status != "success" || len(promResp.Data.Result) == 0 || len(promResp.Data.Result[0].Value) < 2 {
		return 0, false
	}

	raw := fmt.Sprintf("%v", promResp.Data.Result[0].Value[1])
	var value float64
	if _, err := fmt.Sscanf(raw, "%f", &value); err != nil {
		return 0, false
	}
	return value, true
}
