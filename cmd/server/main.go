// Code Scalpel API Server
//
// A RESTful API server for the Code Scalpel semantic analysis platform.
//
// @title Code Scalpel API
// @version 1.0
// @description API server for code semantic analysis and knowledge graph generation
// @host localhost:8080
// @BasePath /api/v1
// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
package main

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/database"
	"github.com/quboliu/code-scalpel/backend/internal/migrate"
	"github.com/quboliu/code-scalpel/backend/pkg/api"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/cache"
	"github.com/quboliu/code-scalpel/backend/pkg/events"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/observability/tracing"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

func main() {
	os.Exit(run())
}

func run() int {
	// Initialize structured logging
	slog.SetDefault(slog.New(tracing.NewSlogHandler(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	}))))

	slog.Info("Starting Code Scalpel API Server")

	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		slog.Error("Failed to load configuration", "error", err)
		return 1
	}

	slog.Info("Configuration loaded",
		"environment", cfg.Server.Environment,
		"port", cfg.Server.Port,
	)

	tracingShutdown, err := tracing.Init(context.Background(), tracing.Config{
		Enabled:     cfg.Server.TracingEnabled,
		ServiceName: "code-scalpel-api",
		Endpoint:    cfg.Server.OTLPEndpoint,
		Insecure:    cfg.Server.OTLPInsecure,
	})
	if err != nil {
		slog.Error("Failed to initialize tracing", "error", err)
		return 1
	}
	defer func() {
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := tracingShutdown(shutdownCtx); err != nil {
			slog.Warn("Failed to shutdown tracing", "error", err)
		}
	}()

	// Connect to PostgreSQL
	db, err := database.Connect(cfg.Database)
	if err != nil {
		slog.Error("Failed to connect to database", "error", err)
		return 1
	}

	runner := migrate.NewRunner(db, migrate.AllMigrations(migrate.RegistryOptions{
		DiagramEmbeddingDimensions: cfg.Embedding.Dimensions,
		LegacyMemoryBasePath:       cfg.Agent.MemoryBasePath,
		AdminEmails:                cfg.Server.AdminEmails,
	}))
	if err := runner.Run(context.Background()); err != nil {
		slog.Error("Failed to run database migrations", "error", err)
		return 1
	}
	slog.Info("Database migration completed")
	eventPublisher := events.NewPublisher(db)
	assets.SetEventPublisher(eventPublisher)
	routine.SetEventPublisher(eventPublisher)

	if err := bootstrap.EnsureDemoUser(db, cfg.DemoUser); err != nil {
		slog.Error("Failed to ensure demo user", "error", err)
		return 1
	}

	if err := bootstrap.EnsureSystemSkills(db); err != nil {
		slog.Warn("Failed to seed system skills", "error", err)
	}

	if err := bootstrap.EnsureSystemDocumentTemplates(db); err != nil {
		slog.Warn("Failed to seed system document templates", "error", err)
	}

	// templates → diagram-sets fusion (task 202605182307): every DiagramSet
	// must have a v1 in diagram_set_versions so the UI version timeline works.
	if err := bootstrap.EnsureBuiltinDiagramSetVersions(db); err != nil {
		slog.Warn("Failed to backfill diagram_set_versions v1", "error", err)
	}

	// Connect to Neo4j
	neo4jClient, err := neo4j.NewClient(cfg.Neo4j)
	if err != nil {
		slog.Warn("Failed to connect to Neo4j, graph features will be unavailable", "error", err)
		neo4jClient = nil
	} else {
		ctx := context.Background()
		if err := neo4jClient.Ping(ctx); err != nil {
			slog.Warn("Neo4j ping failed", "error", err)
		} else {
			slog.Info("Connected to Neo4j", "uri", cfg.Neo4j.URI)
			// Run schema migrations (includes index creation)
			if err := neo4jClient.AutoMigrate(ctx); err != nil {
				slog.Warn("Failed to run Neo4j schema migrations", "error", err)
			}
		}
	}

	// Connect to MinIO/S3
	s3Client, err := s3.NewClient(cfg.MinIO)
	if err != nil {
		slog.Warn("Failed to connect to MinIO, upload features will be unavailable", "error", err)
		s3Client = nil
	} else {
		ctx := context.Background()
		if err := s3Client.EnsureBucket(ctx); err != nil {
			slog.Warn("Failed to ensure S3 bucket", "error", err)
		} else {
			slog.Info("Connected to MinIO", "endpoint", cfg.MinIO.Endpoint, "bucket", cfg.MinIO.Bucket)
			if result, err := bootstrap.EnsureDemoAccountSeedAssets(ctx, db, s3Client, cfg.DemoUser); err != nil {
				slog.Warn("Failed to seed demo account assets", "error", err)
			} else if result.SkippedReason != "" {
				slog.Info("Skipped demo account assets bootstrap", "reason", result.SkippedReason, "root", result.Root)
			} else if result.Codesets > 0 || result.Articles > 0 || result.Diagrams > 0 || result.LegacyDiagramsRehomed > 0 || result.Uploaded > 0 || result.JobsCreated > 0 {
				slog.Info("Demo account assets bootstrap completed",
					"root", result.Root,
					"owner_email", result.OwnerEmail,
					"codesets", result.Codesets,
					"articles", result.Articles,
					"diagrams", result.Diagrams,
					"legacy_diagrams_rehomed", result.LegacyDiagramsRehomed,
					"source_uploaded", result.Uploaded,
					"jobs_created", result.JobsCreated)
			}
		}
	}

	// task 202605241104-space-storage-followups (FU1): Redis cache client.
	// Empty REDIS_ENDPOINT yields a noop client — dev environments without
	// redis stay functional, just without the cache hit boost.
	cacheClient, err := cache.NewClient(cfg.Redis)
	if err != nil {
		slog.Error("Failed to create Redis cache client", "error", err)
		return 1
	}
	defer func() { _ = cacheClient.Close() }()

	// Setup router
	router := api.NewRouter(db, cfg, neo4jClient, s3Client, cacheClient)
	engine := router.Setup()
	appCtx, appCancel := context.WithCancel(context.Background())
	defer appCancel()
	router.StartBackgroundTasks(appCtx)

	// Create HTTP server
	server := &http.Server{
		Addr:         fmt.Sprintf(":%d", cfg.Server.Port),
		Handler:      engine,
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 10 * time.Minute, // LLM synthesis can take 90+ seconds; SSE streams need long-lived writes
		IdleTimeout:  120 * time.Second,
	}

	// Start server in goroutine
	serverErr := make(chan error, 1)
	go func() {
		slog.Info("Server listening", "addr", server.Addr)
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			serverErr <- err
		}
	}()

	// Wait for interrupt signal
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	defer signal.Stop(quit)

	select {
	case <-quit:
		slog.Info("Shutting down server...")
		appCancel()
	case err := <-serverErr:
		slog.Error("Server error", "error", err)
		appCancel()
		if neo4jClient != nil {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if err := neo4jClient.Close(ctx); err != nil {
				slog.Warn("Failed to close Neo4j connection", "error", err)
			}
		}
		return 1
	}

	// Graceful shutdown with timeout
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := server.Shutdown(ctx); err != nil {
		slog.Error("Server forced to shutdown", "error", err)
	}

	// Close Neo4j connection
	if neo4jClient != nil {
		if err := neo4jClient.Close(ctx); err != nil {
			slog.Warn("Failed to close Neo4j connection", "error", err)
		}
	}

	slog.Info("Server exited")
	return 0
}
