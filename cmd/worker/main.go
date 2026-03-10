package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"strings"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/database"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	_ "github.com/quboliu/code-scalpel/backend/pkg/analyzer/treesitter"
	_ "github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
	"github.com/quboliu/code-scalpel/backend/pkg/worker"
)

var version = "worker-v1"

func main() {
	// Setup structured logging
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	}))
	slog.SetDefault(logger)

	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		logger.Error("failed to load configuration", "error", err)
		os.Exit(1)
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

	// Get analyzer for language
	az, err := analyzer.Get(lang)
	if err != nil {
		logger.Error("unsupported language", "language", lang, "error", err)
		// List supported languages
		supported := strings.Join(analyzer.DefaultRegistry.Languages(), ", ")
		logger.Info("supported languages", "languages", supported)
		os.Exit(1)
	}

	// Connect to PostgreSQL
	db, err := database.Connect(cfg.Database)
	if err != nil {
		logger.Error("failed to connect to PostgreSQL", "error", err)
		os.Exit(1)
	}
	logger.Info("connected to PostgreSQL")

	// Connect to Neo4j
	neo4j, err := neo4jclient.NewClient(cfg.Neo4j)
	if err != nil {
		logger.Error("failed to connect to Neo4j", "error", err)
		os.Exit(1)
	}
	defer neo4j.Close(context.Background())
	logger.Info("connected to Neo4j")

	if err := neo4j.EnsureIndexes(context.Background()); err != nil {
		logger.Warn("failed to ensure Neo4j indexes", "error", err)
	}

	// Connect to MinIO/S3
	s3, err := s3client.NewClient(cfg.MinIO)
	if err != nil {
		logger.Error("failed to connect to MinIO", "error", err)
		os.Exit(1)
	}

	// Ensure bucket exists
	if err := s3.EnsureBucket(context.Background()); err != nil {
		logger.Error("failed to ensure S3 bucket", "error", err)
		os.Exit(1)
	}
	logger.Info("connected to MinIO", "bucket", s3.Bucket())

	// Create task queue
	taskQueue := queue.New(db)

	// Set build info metric
	metrics.SetBuildInfo(version, fmt.Sprintf("worker-%s", lang))

	// Create and run worker
	w := worker.New(worker.Config{
		Queue:         taskQueue,
		S3:            s3,
		Neo4j:         neo4j,
		Analyzer:      az,
		SandboxConfig: cfg.Sandbox,
		Language:      lang,
		Logger:        logger,
	})

	ctx := context.Background()
	if err := w.Run(ctx); err != nil {
		logger.Error("worker error", "error", err)
		os.Exit(1)
	}

	fmt.Println("Worker shutdown complete")
}
