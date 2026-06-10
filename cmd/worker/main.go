package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/database"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	_ "github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/javajdt"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/javasoot"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/joern"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/rustanalyzer"
	_ "github.com/quboliu/code-scalpel/backend/pkg/analyzer/treesitter"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/typescript"
	graphapi "github.com/quboliu/code-scalpel/backend/pkg/api/graph"
	"github.com/quboliu/code-scalpel/backend/pkg/coordination"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/spacebackfill"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
	"github.com/quboliu/code-scalpel/backend/pkg/worker"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"gorm.io/gorm"
)

var version = "worker-v1"

func main() {
	os.Exit(run())
}

func run() int {
	// Setup structured logging
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	}))
	slog.SetDefault(logger)

	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		logger.Error("failed to load configuration", "error", err)
		return 1
	}

	mode := cfg.Worker.NormalizedMode()
	if mode == "generation" {
		return runGenerationWorker(cfg, logger)
	}
	// task 202605240923-space-storage-m1-foundations (T9): Space backfill
	// worker — migrates legacy revisions' ContentText into CAS blobs.
	if mode == "space-backfill" {
		return runSpaceBackfillWorker(cfg, logger)
	}

	// Determine language from config or env
	lang := cfg.Worker.Language
	if lang == "" {
		lang = os.Getenv("LANGUAGE")
	}
	if lang == "" {
		lang = "go" // Default
	}
	lang = strings.ToLower(lang)

	logger.Info("starting analysis worker", "version", version, "language", lang)

	analyzer.DefaultRegistry.Register(javajdt.New(javajdt.DefaultConfig()))
	analyzer.DefaultRegistry.Register(javasoot.New(javasoot.DefaultConfig()))
	analyzer.DefaultRegistry.Register(rustanalyzer.New(rustanalyzer.DefaultConfig()))
	analyzer.DefaultRegistry.Register(typescript.New(typescript.DefaultConfig()))
	// 注册 4 个 Joern analyzer（rust/c/cpp/python 共享 JoernAnalyzer struct，按 Language() 区分）。
	for _, joernLang := range []string{analyzer.LanguageRust, analyzer.LanguageC, analyzer.LanguageCpp, analyzer.LanguagePython} {
		ja, err := joern.New(joernLang, joern.DefaultConfig())
		if err != nil {
			logger.Warn("joern analyzer register failed", "language", joernLang, "error", err)
			continue
		}
		analyzer.DefaultRegistry.Register(ja)
	}
	engineFlags := analyzer.EngineFlags{
		JavaEngine:       cfg.Worker.JavaEngine,
		JavaEngineSoot:   cfg.Worker.JavaEngineSoot,
		RustEngine:       cfg.Worker.RustEngine,
		TypescriptEngine: cfg.Worker.TypescriptEngine,
		JoernEngine:      cfg.Worker.JoernEngine,
	}

	// Get analyzer for language
	az := analyzer.Resolve(analyzer.DefaultRegistry, lang, engineFlags)
	if az == nil {
		logger.Error("unsupported language", "language", lang)
		// List supported languages
		supported := strings.Join(analyzer.DefaultRegistry.Languages(), ", ")
		logger.Info("supported languages", "languages", supported)
		return 1
	}

	// Connect to PostgreSQL
	db, err := database.Connect(cfg.Database)
	if err != nil {
		logger.Error("failed to connect to PostgreSQL", "error", err)
		return 1
	}
	logger.Info("connected to PostgreSQL")

	// Connect to Neo4j
	neo4j, err := neo4jclient.NewClient(cfg.Neo4j)
	if err != nil {
		logger.Error("failed to connect to Neo4j", "error", err)
		return 1
	}
	defer func() {
		if err := neo4j.Close(context.Background()); err != nil {
			logger.Warn("failed to close Neo4j client", "error", err)
		}
	}()
	logger.Info("connected to Neo4j")

	if err := neo4j.EnsureIndexes(context.Background()); err != nil {
		logger.Warn("failed to ensure Neo4j indexes", "error", err)
	}

	// Connect to MinIO/S3
	s3, err := s3client.NewClient(cfg.MinIO)
	if err != nil {
		logger.Error("failed to connect to MinIO", "error", err)
		return 1
	}

	// Ensure bucket exists
	if err := s3.EnsureBucket(context.Background()); err != nil {
		logger.Error("failed to ensure S3 bucket", "error", err)
		return 1
	}
	logger.Info("connected to MinIO", "bucket", s3.Bucket())

	// Create task queue
	taskQueue := queue.New(db)

	sqlDB, err := db.DB()
	if err != nil {
		logger.Error("failed to get underlying PostgreSQL handle", "error", err)
		return 1
	}

	graphWriteLimiter := coordination.NewGraphWriteLimiter(
		sqlDB,
		cfg.Worker.GraphWriteLockNamespace,
		cfg.Worker.GraphWriteMaxConcurrency,
		cfg.Worker.GraphWriteLockPollInterval,
	)
	insightsPrebuilder := graphapi.NewService(db, neo4j, cfg.Graph)

	// Set build info metric
	metrics.SetBuildInfo(version, fmt.Sprintf("worker-%s", lang))

	metricsServer := newWorkerMetricsServer(cfg.Worker.MetricsPort, "code-scalpel-worker", db, neo4j, s3)
	go func() {
		if err := metricsServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Error("worker metrics server failed", "error", err)
		}
	}()
	defer func() {
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := metricsServer.Shutdown(shutdownCtx); err != nil {
			logger.Warn("worker metrics server shutdown failed", "error", err)
		}
	}()
	logger.Info("worker metrics server listening", "addr", metricsServer.Addr)

	// 创建 LISTEN/NOTIFY 监听器（用于事件驱动的任务轮询）
	queueListener := queue.NewListener(cfg.Database.DSN(), queue.JobReadyChannel(lang))
	queueListener.Start(context.Background())
	defer queueListener.Close()
	logger.Info("queue listener 已启动", "channel", queue.JobReadyChannel(lang))

	// Create and run worker
	w := worker.New(worker.Config{
		WorkerConfig:             cfg.Worker,
		DB:                       db,
		Queue:                    taskQueue,
		S3:                       s3,
		Neo4j:                    neo4j,
		Analyzer:                 az,
		EngineFlags:              engineFlags,
		Registry:                 analyzer.DefaultRegistry,
		SandboxConfig:            cfg.Sandbox,
		Language:                 lang,
		GraphWriteLimiter:        graphWriteLimiter,
		InsightsPrebuilder:       insightsPrebuilder,
		InsightsBuildOnSuccess:   cfg.Graph.InsightsBuildOnSuccess,
		InsightsBuildTimeout:     cfg.Graph.InsightsBuildTimeout,
		InsightsBuildConcurrency: cfg.Graph.InsightsBuildConcurrency,
		QueueListener:            queueListener,
		PoolMinWorkers:           cfg.Worker.PoolMinWorkers,
		PoolMaxWorkers:           cfg.Worker.PoolMaxWorkers,
		PoolScaleInterval:        cfg.Worker.PoolScaleInterval,
		IncrementalEnabled:       cfg.Worker.IncrementalEnabled,
		Logger:                   logger,
	})

	ctx := context.Background()
	if err := w.Run(ctx); err != nil {
		logger.Error("worker error", "error", err)
		return 1
	}

	fmt.Println("Worker shutdown complete")
	return 0
}

func runGenerationWorker(cfg *config.Config, logger *slog.Logger) int {
	logger.Info("starting generation worker", "version", version)

	db, err := database.Connect(cfg.Database)
	if err != nil {
		logger.Error("failed to connect to PostgreSQL", "error", err)
		return 1
	}
	logger.Info("connected to PostgreSQL")

	s3, err := s3client.NewClient(cfg.MinIO)
	if err != nil {
		logger.Error("failed to create S3 client", "error", err)
		return 1
	}
	logger.Info("connected to object storage")

	metrics.SetBuildInfo(version, "worker-generation")

	metricsServer := newWorkerMetricsServer(cfg.Worker.MetricsPort, "code-scalpel-generation-worker", db, nil, s3)
	go func() {
		if err := metricsServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Error("worker metrics server failed", "error", err)
		}
	}()
	defer func() {
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := metricsServer.Shutdown(shutdownCtx); err != nil {
			logger.Warn("worker metrics server shutdown failed", "error", err)
		}
	}()
	logger.Info("worker metrics server listening", "addr", metricsServer.Addr)

	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()

	processor := generationruntime.NewProcessor(db, cfg.Generation, s3)
	processor.Run(ctx)
	logger.Info("generation worker shutdown complete")
	return 0
}

// runSpaceBackfillWorker migrates legacy project_space_revisions rows
// (those still carrying their payload in ContentText, pre-T3) into the
// new CAS blob storage. Runs as a continuous low-priority background
// loop; SIGTERM stops it cleanly between batches.
//
// task 202605240923-space-storage-m1-foundations (T9).
func runSpaceBackfillWorker(cfg *config.Config, logger *slog.Logger) int {
	logger.Info("starting space-backfill worker", "version", version)

	db, err := database.Connect(cfg.Database)
	if err != nil {
		logger.Error("failed to connect to PostgreSQL", "error", err)
		return 1
	}
	logger.Info("connected to PostgreSQL")

	s3, err := s3client.NewClient(cfg.MinIO)
	if err != nil {
		logger.Error("failed to create S3 client", "error", err)
		return 1
	}
	logger.Info("connected to object storage")

	metrics.SetBuildInfo(version, "worker-space-backfill")

	metricsServer := newWorkerMetricsServer(cfg.Worker.MetricsPort, "code-scalpel-space-backfill-worker", db, nil, s3)
	go func() {
		if err := metricsServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Error("worker metrics server failed", "error", err)
		}
	}()
	defer func() {
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := metricsServer.Shutdown(shutdownCtx); err != nil {
			logger.Warn("worker metrics server shutdown failed", "error", err)
		}
	}()
	logger.Info("worker metrics server listening", "addr", metricsServer.Addr)

	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()

	runner := &spacebackfill.Runner{DB: db, S3: s3}
	if err := runner.Run(ctx); err != nil && !errors.Is(err, context.Canceled) {
		logger.Error("space-backfill worker error", "error", err)
		return 1
	}
	logger.Info("space-backfill worker shutdown complete")
	return 0
}

func newWorkerMetricsServer(port int, serviceName string, db *gorm.DB, neo4j *neo4jclient.Client, s3 *s3client.Client) *http.Server {
	mux := http.NewServeMux()
	mux.Handle("/metrics", promhttp.Handler())
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = fmt.Fprintf(w, `{"status":"healthy","service":"%s"}`, serviceName)
	})
	mux.HandleFunc("/ready", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()

		sqlDB, err := db.DB()
		if err != nil || sqlDB.PingContext(ctx) != nil {
			http.Error(w, `{"status":"not ready","error":"database unavailable"}`, http.StatusServiceUnavailable)
			return
		}
		if neo4j != nil && neo4j.Ping(ctx) != nil {
			http.Error(w, `{"status":"not ready","error":"neo4j unavailable"}`, http.StatusServiceUnavailable)
			return
		}
		if s3 != nil {
			if _, err := s3.BucketExists(ctx); err != nil {
				http.Error(w, `{"status":"not ready","error":"storage unavailable"}`, http.StatusServiceUnavailable)
				return
			}
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = fmt.Fprintf(w, `{"status":"ready","service":"%s"}`, serviceName)
	})

	return &http.Server{
		Addr:              fmt.Sprintf(":%d", port),
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}
}
