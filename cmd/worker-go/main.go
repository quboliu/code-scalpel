// Go Analysis Worker Service
// Continuously polls for analysis jobs, processes Go code, and stores results in Neo4j.
package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/database"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
	"github.com/quboliu/code-scalpel/backend/pkg/worker"
)

var version = "worker-go-v1"

func main() {
	// Setup structured logging
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	}))
	slog.SetDefault(logger)

	logger.Info("starting Go analysis worker", "version", version)

	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		logger.Error("failed to load configuration", "error", err)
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

	// Create Go analyzer
	analyzer := worker.NewGoAnalyzer(version)

	// Create and run worker
	w := worker.New(worker.Config{
		Queue:         taskQueue,
		S3:            s3,
		Neo4j:         neo4j,
		Analyzer:      analyzer,
		SandboxConfig: cfg.Sandbox,
		Language:      "go",
		Logger:        logger,
	})

	ctx := context.Background()
	if err := w.Run(ctx); err != nil {
		logger.Error("worker error", "error", err)
		os.Exit(1)
	}

	fmt.Println("Worker shutdown complete")
}
