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

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/database"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/internal/bootstrap"
	"github.com/quboliu/code-scalpel/backend/pkg/api"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

func main() {
	// Initialize structured logging
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	})))

	slog.Info("Starting Code Scalpel API Server")

	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		slog.Error("Failed to load configuration", "error", err)
		os.Exit(1)
	}

	slog.Info("Configuration loaded",
		"environment", cfg.Server.Environment,
		"port", cfg.Server.Port,
	)

	// Connect to PostgreSQL
	db, err := database.Connect(cfg.Database)
	if err != nil {
		slog.Error("Failed to connect to database", "error", err)
		os.Exit(1)
	}

	// Drop the legacy global unique index on document_collections.slug so that
	// AutoMigrate can recreate the new per-owner composite unique index.
	if err := db.Exec("DROP INDEX IF EXISTS idx_document_collections_slug").Error; err != nil {
		slog.Warn("Failed to drop legacy document_collections.slug index", "error", err)
	}

	// Draw V3: ensure pgvector extension exists before AutoMigrate, otherwise
	// the VECTOR column type in models.DiagramEmbedding can't be created.
	// Image is pgvector/pgvector:pg16, so the extension files are on disk;
	// this just registers it in the current database.
	if err := db.Exec("CREATE EXTENSION IF NOT EXISTS vector").Error; err != nil {
		slog.Error("Failed to create pgvector extension", "error", err)
		os.Exit(1)
	}

	// Auto-migrate database schema
	if err := db.AutoMigrate(
		&models.User{},
		&models.Project{},
		&models.Job{},
		&models.GraphInsightSnapshot{},
		&models.TemplateCategory{},
		&models.Template{},
		&models.TemplateVersion{},
		&models.GenerationRun{},
		&models.GenerationContextItem{},
		&models.GenerationArtifact{},
		&models.GenerationFeedback{},
		&models.ProfileUpload{},
		&models.CodesetTemplate{},
		&models.CardDeck{},
		&models.AgentSession{},
		&models.AgentStep{},
		&models.AdvisorConversation{},
		&models.AdvisorMessage{},
		&models.DocumentLink{},
		&models.TemplateExtraction{},
		&models.DocumentCollection{},
		&models.Document{},
		&models.GraphBookmark{},
		// Draw V3: Diagram Sets domain
		&models.DiagramSet{},
		&models.DiagramTag{},
		&models.DiagramEmbedding{},
		&models.DiagramIndexJob{},
	); err != nil {
		slog.Error("Failed to migrate database", "error", err)
		os.Exit(1)
	}
	slog.Info("Database migration completed")

	if err := bootstrap.EnsureDemoUser(db, cfg.DemoUser); err != nil {
		slog.Error("Failed to ensure demo user", "error", err)
		os.Exit(1)
	}

	if err := bootstrap.EnsureSystemTemplates(db); err != nil {
		slog.Warn("Failed to seed system templates", "error", err)
	}

	// Migrate kind='document' templates into the demo/admin user's default
	// document collection. Idempotent; failures are logged and non-fatal.
	if cfg.DemoUser.Email != "" {
		var demoUser models.User
		if err := db.Where("email = ?", cfg.DemoUser.Email).First(&demoUser).Error; err != nil {
			slog.Warn("Skipping doc-template migration: demo user lookup failed",
				"email", cfg.DemoUser.Email, "error", err)
		} else {
			if err := bootstrap.MigrateDocTemplatesToCollections(db, demoUser.ID); err != nil {
				slog.Warn("Failed to migrate document templates to collections", "error", err)
			}
		}
	}

	if err := bootstrap.BackfillDocumentFrameworks(db); err != nil {
		slog.Warn("Backfill document frameworks failed", "error", err)
	}

	if err := bootstrap.EnsureSystemCardDecks(db); err != nil {
		slog.Warn("Failed to seed system card decks", "error", err)
	}

	if err := bootstrap.EnsureSystemDiagrams(db); err != nil {
		slog.Warn("Failed to seed system diagram sets", "error", err)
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
		}
	}

	// Setup router
	router := api.NewRouter(db, cfg, neo4jClient, s3Client)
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
	go func() {
		slog.Info("Server listening", "addr", server.Addr)
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("Server error", "error", err)
			os.Exit(1)
		}
	}()

	// Wait for interrupt signal
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	slog.Info("Shutting down server...")
	appCancel()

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
}
