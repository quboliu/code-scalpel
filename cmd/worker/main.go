package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path"
	"regexp"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/database"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/bootstrap"
	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/graded"
	diagramsetapi "github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	filesapi "github.com/quboliu/code-scalpel/backend/pkg/api/files"
	graphapi "github.com/quboliu/code-scalpel/backend/pkg/api/graph"
	paradigmapi "github.com/quboliu/code-scalpel/backend/pkg/api/paradigm"
	spaceapi "github.com/quboliu/code-scalpel/backend/pkg/api/space"
	"github.com/quboliu/code-scalpel/backend/pkg/artifact"
	"github.com/quboliu/code-scalpel/backend/pkg/codesetreverse"
	"github.com/quboliu/code-scalpel/backend/pkg/coordination"
	"github.com/quboliu/code-scalpel/backend/pkg/events"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	graphlayout "github.com/quboliu/code-scalpel/backend/pkg/graph/layout"
	forcemaplayout "github.com/quboliu/code-scalpel/backend/pkg/graph/layout/forcemap"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/maptile"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/readmodel"
	"github.com/quboliu/code-scalpel/backend/pkg/hooks"
	"github.com/quboliu/code-scalpel/backend/pkg/lexicon"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/observability/tracing"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmextraction"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/rag"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
	"github.com/quboliu/code-scalpel/backend/pkg/scripts"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
	"github.com/quboliu/code-scalpel/backend/pkg/worker"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var version = "worker-v1"

const (
	generationNeo4jConnectAttempts = 30
	generationNeo4jConnectDelay    = 2 * time.Second
	generationNeo4jPingTimeout     = 5 * time.Second
)

func main() {
	os.Exit(run())
}

func run() int {
	// Setup structured logging
	logger := slog.New(tracing.NewSlogHandler(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	})))
	slog.SetDefault(logger)

	// Load configuration
	cfg, err := config.Load()
	if err != nil {
		logger.Error("failed to load configuration", "error", err)
		return 1
	}

	tracingShutdown, err := tracing.Init(context.Background(), tracing.Config{
		Enabled:     cfg.Worker.TracingEnabled,
		ServiceName: "code-scalpel-worker",
		Endpoint:    cfg.Worker.OTLPEndpoint,
		Insecure:    cfg.Worker.OTLPInsecure,
	})
	if err != nil {
		logger.Error("failed to initialize tracing", "error", err)
		return 1
	}
	defer func() {
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := tracingShutdown(shutdownCtx); err != nil {
			logger.Warn("failed to shutdown tracing", "error", err)
		}
	}()

	mode := cfg.Worker.NormalizedMode()
	if mode == "generation" {
		return runGenerationWorker(cfg, logger)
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

	engineFlags := analyzer.EngineFlags{
		JavaEngine:       cfg.Worker.JavaEngine,
		JavaEngineSoot:   cfg.Worker.JavaEngineSoot,
		RustEngine:       cfg.Worker.RustEngine,
		TypescriptEngine: cfg.Worker.TypescriptEngine,
		JoernEngine:      cfg.Worker.JoernEngine,
	}
	registry := bootstrap.BuildRegistry(engineFlags, logger)

	// Get analyzer for language
	az := analyzer.Resolve(registry, lang, engineFlags)
	if az == nil {
		logger.Error("unsupported language", "language", lang)
		// List supported languages
		supported := strings.Join(registry.Languages(), ", ")
		logger.Info("supported languages", "languages", supported)
		return 1
	}
	az = graded.Wrap(az, lang)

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
	artifactOrchestrator := artifact.NewOrchestrator(db, taskQueue)
	eventPublisher := events.NewPublisher(db)

	sqlDB, err := db.DB()
	if err != nil {
		logger.Error("failed to get underlying PostgreSQL handle", "error", err)
		return 1
	}

	graphWriteLimiter := coordination.NewGraphWriteLimiter(
		sqlDB,
		cfg.Worker.GraphWriteLockNamespace,
		cfg.Worker.GraphWriteProjectLockNamespace,
		cfg.Worker.GraphWriteMaxConcurrency,
		cfg.Worker.GraphWriteLockPollInterval,
	)
	graphReadModel := readmodel.NewNeo4j(neo4j)
	insightsPrebuilder := graphapi.NewService(graphapi.NewGormRepository(db), cfg.Graph).WithReadModel(graphReadModel)
	layoutPrecomputer := neo4jclient.NewLayoutPrecomputer(neo4j, sqlDB,
		neo4jclient.WithLayoutOptions(graphlayout.Options{
			StructuralPackageThreshold: cfg.Graph.LayoutStructuralPackageThreshold,
		}),
		// 力导向布局引擎子进程（ADR 0023 修订三 / M1）。取代旧 ELK 摆位。
		neo4jclient.WithLayouter(forcemaplayout.New(forcemaplayout.Config{
			NodeCmd:    cfg.Graph.LayoutForcemapNodeCmd,
			ScriptPath: cfg.Graph.LayoutForcemapScript,
		})),
		// 布局写盘后产整套地图瓦片并原子切版本（ADR 0023 / 设计 D6）。
		neo4jclient.WithTileStore(maptile.NewStore(db), maptile.Options{}),
	)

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
		WorkerConfig:       cfg.Worker,
		DB:                 db,
		Queue:              taskQueue,
		S3:                 s3,
		Neo4j:              neo4j,
		Analyzer:           az,
		EngineFlags:        engineFlags,
		Registry:           registry,
		SandboxConfig:      cfg.Sandbox,
		Language:           lang,
		GraphWriteLimiter:  graphWriteLimiter,
		InsightsPrebuilder: insightsPrebuilder,
		ArtifactDispatcher: artifactDispatchFunc(func(ctx context.Context, projectID uuid.UUID, analysisVersion string) error {
			_, err := artifactOrchestrator.Dispatch(ctx, projectID, analysisVersion)
			return err
		}),
		EventPublisher:           eventPublisher,
		InsightsBuildOnSuccess:   cfg.Graph.InsightsBuildOnSuccess,
		InsightsBuildTimeout:     cfg.Graph.InsightsBuildTimeout,
		InsightsBuildConcurrency: cfg.Graph.InsightsBuildConcurrency,
		LayoutPrecomputer:        layoutPrecomputer,
		LayoutBuildOnSuccess:     true,
		LayoutBuildTimeout:       5 * time.Minute,
		LayoutBuildConcurrency:   1,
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

	neo4jClient, err := connectGenerationNeo4j(context.Background(), cfg.Neo4j, logger)
	if err != nil {
		logger.Error("failed to connect to Neo4j for artifact processor after retries", "error", err)
		return 1
	}
	defer func() {
		if err := neo4jClient.Close(context.Background()); err != nil {
			logger.Warn("failed to close Neo4j client", "error", err)
		}
	}()
	logger.Info("connected to Neo4j for artifact processor")

	metrics.SetBuildInfo(version, "worker-generation")

	metricsServer := newWorkerMetricsServer(cfg.Worker.MetricsPort, "code-scalpel-generation-worker", db, neo4jClient, s3)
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

	runtimeConfig := runtimeconfig.NewStore(db, cfg)
	llmProvider := runtimeconfig.NewDynamicCompletionProvider(runtimeConfig)
	generationProcessor := generationruntime.NewProcessorWithRuntime(db, cfg.Generation, llmProvider, runtimeConfig, s3)
	generationProcessor.Start(ctx)
	startCodesetParadigmPipeline(ctx, db, neo4jClient, s3, llmProvider, cfg, logger)

	eventPublisher := events.NewPublisher(db)
	artifactProcessor := artifact.NewProcessor(db, buildArtifactHandlers(db, cfg, runtimeConfig, neo4jClient, s3)).
		WithOptions(artifact.ProcessorOptions{
			MaxWorkers:        cfg.Worker.ArtifactWorkerConcurrency,
			HeartbeatInterval: cfg.Worker.ArtifactHeartbeatInterval,
			RecoveryInterval:  cfg.Worker.ArtifactRecoveryInterval,
			TrackTimeouts: map[models.ArtifactTrack]time.Duration{
				models.ArtifactTrackEnrich:  cfg.Worker.ArtifactEnrichTimeout,
				models.ArtifactTrackLexicon: cfg.Worker.ArtifactLexiconTimeout,
				models.ArtifactTrackProfile: cfg.Worker.ArtifactProfileTimeout,
				models.ArtifactTrackDiagram: cfg.Worker.ArtifactDiagramTimeout,
			},
		}).
		WithEventPublisher(eventPublisher).
		WithMemoryStore(memorycore.NewStore(db, nil))
	artifactProcessor.Start(ctx)

	scriptService := scripts.NewService(db)
	scriptExecutor := scripts.NewExecutor(scripts.NewDefaultRunner(db, memorycore.NewStore(db, nil)))
	hookProcessor := hooks.NewProcessor(db, scriptService, scriptExecutor)
	hookProcessor.Start(ctx)
	startHookEventConsumer(ctx, db, logger)

	<-ctx.Done()
	logger.Info("generation worker shutdown complete")
	return 0
}

func connectGenerationNeo4j(ctx context.Context, cfg config.Neo4jConfig, logger *slog.Logger) (*neo4jclient.Client, error) {
	var client *neo4jclient.Client
	err := retryDependency(ctx, generationNeo4jConnectAttempts, generationNeo4jConnectDelay, logger, "Neo4j for artifact processor", func(ctx context.Context) error {
		c, err := neo4jclient.NewClient(cfg)
		if err != nil {
			return fmt.Errorf("create client: %w", err)
		}
		pingCtx, cancel := context.WithTimeout(ctx, generationNeo4jPingTimeout)
		err = c.Ping(pingCtx)
		cancel()
		if err != nil {
			if closeErr := c.Close(context.Background()); closeErr != nil && logger != nil {
				logger.Warn("failed to close Neo4j client after ping failure", "error", closeErr)
			}
			return fmt.Errorf("ping: %w", err)
		}
		client = c
		return nil
	})
	if err != nil {
		return nil, err
	}
	return client, nil
}

func retryDependency(ctx context.Context, attempts int, delay time.Duration, logger *slog.Logger, name string, check func(context.Context) error) error {
	if attempts < 1 {
		attempts = 1
	}
	if check == nil {
		return fmt.Errorf("%s readiness check is not configured", name)
	}
	var lastErr error
	for attempt := 1; attempt <= attempts; attempt++ {
		if err := ctx.Err(); err != nil {
			return err
		}
		if err := check(ctx); err != nil {
			lastErr = err
		} else {
			return nil
		}
		if attempt == attempts {
			break
		}
		if logger != nil {
			logger.Warn("dependency not ready; retrying",
				"dependency", name,
				"attempt", attempt,
				"max_attempts", attempts,
				"error", lastErr,
			)
		}
		if delay <= 0 {
			continue
		}
		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return ctx.Err()
		case <-timer.C:
		}
	}
	return fmt.Errorf("%s not ready after %d attempt(s): %w", name, attempts, lastErr)
}

func startHookEventConsumer(ctx context.Context, db *gorm.DB, logger *slog.Logger) {
	consumer := events.NewConsumer(db)
	dispatcher := hooks.NewDispatcher(db, hooks.DispatcherConfig{Logger: logger})
	go func() {
		ticker := time.NewTicker(2 * time.Second)
		defer ticker.Stop()
		for {
			_, err := consumer.ConsumeBatch(ctx, "hooks.dispatcher.v1", 100, dispatcher.HandleEvents)
			if err != nil {
				logger.Warn("hook event consumer failed", "error", err)
			}
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()
}

// startCodesetParadigmPipeline owns S3a's durable event subscription and the
// shared extraction dispatcher in the generation worker. The analysis worker
// only appends analysis.completed; it never waits for reverse-design work.
func startCodesetParadigmPipeline(ctx context.Context, db *gorm.DB, neo4j *neo4jclient.Client, s3 *s3client.Client, provider generationruntime.CompletionProvider, cfg *config.Config, logger *slog.Logger) {
	if db == nil || cfg == nil {
		return
	}
	queue := paradigmextraction.NewQueue(db)
	space := spaceapi.NewService(spaceapi.NewGormRepository(db), s3, nil)
	paradigmService := paradigmapi.NewService(paradigmapi.NewGormRepository(db))
	graphFacts := graphapi.NewService(graphapi.NewGormRepository(db), cfg.Graph).
		WithReadModel(readmodel.NewNeo4j(neo4j))
	reverse := codesetreverse.New(
		codesetreverse.NewGormProjectLoader(db), codesetreverse.NewSpaceReader(space), space,
		codesetreverse.NewParadigmWriter(paradigmService), provider, cfg.Generation.DefaultModel,
	).WithGraphFacts(codesetreverse.NewGraphReader(graphFacts))
	extractor := paradigmextraction.NewExtractor(db, provider, cfg.Generation.DefaultModel).WithCodesetReverse(reverse)
	dispatcher := paradigmextraction.NewDispatcher(paradigmextraction.DispatcherConfig{
		Queue: queue, Extractor: extractor, Logger: logger,
		BackfillDisabled:       os.Getenv("CS_PARADIGM_BACKFILL_DISABLED") == "true",
		CodesetBackfillEnabled: os.Getenv("CS_PARADIGM_CODESET_BACKFILL_DISABLED") == "false",
	})
	go dispatcher.Run(ctx)

	consumer := events.NewConsumer(db)
	subscriber := paradigmextraction.NewAnalysisCompletedSubscriber(queue)
	go func() {
		ticker := time.NewTicker(2 * time.Second)
		defer ticker.Stop()
		for {
			_, err := consumer.ConsumeBatch(ctx, "paradigm.codeset.analysis-completed.v1", 100, subscriber.HandleEvents)
			if err != nil && ctx.Err() == nil {
				logger.Warn("codeset paradigm event consumer failed", "error", err)
			}
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()
}

type artifactDispatchFunc func(ctx context.Context, projectID uuid.UUID, analysisVersion string) error

func (f artifactDispatchFunc) Dispatch(ctx context.Context, projectID uuid.UUID, analysisVersion string) error {
	return f(ctx, projectID, analysisVersion)
}

type lexiconEngineAdapter struct {
	engine *lexicon.Engine
}

func (a lexiconEngineAdapter) Build(ctx context.Context, projectID uuid.UUID, analysisVersion string) (artifact.LexiconBuildResult, error) {
	result, err := a.engine.Build(ctx, projectID, analysisVersion)
	if err != nil {
		return artifact.LexiconBuildResult{}, err
	}
	return artifact.LexiconBuildResult{
		TermCount:              result.TermCount,
		CandidateCount:         result.CandidateCount,
		BucketCount:            result.BucketCount,
		Provider:               result.Provider,
		DroppedTermCount:       result.DroppedTermCount,
		DroppedTermReasons:     result.DroppedTermReasons,
		ConceptTermCount:       result.ConceptTermCount,
		SymbolTermCount:        result.SymbolTermCount,
		SymbolCandidateCount:   result.SymbolCandidateCount,
		SymbolModuleCount:      result.SymbolModuleCount,
		SymbolFileCount:        result.SymbolFileCount,
		SymbolTruncatedCount:   result.SymbolTruncatedCount,
		SymbolTruncationNotice: result.SymbolTruncationNotice,
	}, nil
}

type artifactSpacePublisher struct {
	db    *gorm.DB
	space *spaceapi.Service
}

func (p artifactSpacePublisher) projectOwner(ctx context.Context, projectID uuid.UUID) (uuid.UUID, error) {
	var project models.Project
	if err := p.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return uuid.Nil, err
	}
	return project.OwnerID, nil
}

// rotateExisting 实现「canonical 干净名恒指最新版」的产物归档轮替
// （task 202607050629）：若 canonical 路径已有同名产物——
//   - 内容 sha256 与本次相同 → 幂等跳过（skip=true，返回既有 item）；
//   - 内容不同 → 把旧文件改名为 <stem>.v<N>.<ext>（N 递增，v1 最旧，
//     RenameItem 仅改 path 不动内容与 item id），canonical 让位给新版。
//
// 旧版本由用户在 Space 页手动删除，系统不自动清理。
func (p artifactSpacePublisher) rotateExisting(ctx context.Context, projectID, userID uuid.UUID, filePath string, newContent []byte) (bool, *models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	err := p.db.WithContext(ctx).
		Where("project_id = ? AND path = ? AND item_type = ? AND deleted_at IS NULL",
			projectID, filePath, models.SpaceItemTypeFile).
		First(&item).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return false, nil, nil
		}
		return false, nil, err
	}
	if item.CurrentRevisionID != nil {
		var rev models.ProjectSpaceRevision
		if p.db.WithContext(ctx).First(&rev, "id = ?", *item.CurrentRevisionID).Error == nil && rev.ChecksumSHA256 != "" {
			sum := sha256.Sum256(newContent)
			if rev.ChecksumSHA256 == hex.EncodeToString(sum[:]) {
				return true, &item, nil
			}
		}
	}
	archivePath, err := p.nextArchivePath(ctx, projectID, filePath)
	if err != nil {
		return false, nil, err
	}
	if _, _, err := p.space.RenameItem(ctx, projectID, userID, spaceapi.RenameItemRequest{
		FromPath: filePath,
		ToPath:   archivePath,
	}); err != nil {
		return false, nil, fmt.Errorf("archive %s -> %s: %w", filePath, archivePath, err)
	}
	return false, nil, nil
}

var artifactArchiveSuffixRe = regexp.MustCompile(`\.v(\d+)(\.[^./]+)$`)

func (p artifactSpacePublisher) nextArchivePath(ctx context.Context, projectID uuid.UUID, filePath string) (string, error) {
	ext := path.Ext(filePath)
	stem := strings.TrimSuffix(filePath, ext)
	var paths []string
	if err := p.db.WithContext(ctx).Model(&models.ProjectSpaceItem{}).
		Where("project_id = ? AND deleted_at IS NULL AND path LIKE ?", projectID, stem+".v%"+ext).
		Pluck("path", &paths).Error; err != nil {
		return "", err
	}
	maxN := 0
	for _, existingPath := range paths {
		if m := artifactArchiveSuffixRe.FindStringSubmatch(existingPath); m != nil {
			if n, err := strconv.Atoi(m[1]); err == nil && n > maxN {
				maxN = n
			}
		}
	}
	return fmt.Sprintf("%s.v%d%s", stem, maxN+1, ext), nil
}

func (p artifactSpacePublisher) PublishMarkdown(ctx context.Context, projectID uuid.UUID, filePath string, content string, metadata map[string]any) (artifact.PublishedFile, error) {
	userID, err := p.projectOwner(ctx, projectID)
	if err != nil {
		return artifact.PublishedFile{}, err
	}
	if skip, existing, err := p.rotateExisting(ctx, projectID, userID, filePath, []byte(content)); err != nil {
		return artifact.PublishedFile{}, err
	} else if skip {
		return artifact.PublishedFile{ID: existing.ID, Path: existing.Path, MimeType: existing.MimeType, Size: int64(len([]byte(content)))}, nil
	}
	item, _, err := p.space.PublishGeneratedMarkdown(ctx, projectID, userID, spaceapi.PublishGeneratedMarkdownRequest{
		Path:          filePath,
		Content:       content,
		Visibility:    models.SpaceVisibilityProject,
		Overwrite:     true,
		ChangeSummary: "自动生成产物",
		Metadata:      metadata,
	})
	if err != nil {
		return artifact.PublishedFile{}, err
	}
	return artifact.PublishedFile{ID: item.ID, Path: item.Path, MimeType: item.MimeType, Size: int64(len([]byte(content)))}, nil
}

func (p artifactSpacePublisher) UploadFile(ctx context.Context, projectID uuid.UUID, filePath string, data []byte, mimeType string, metadata map[string]any) (artifact.PublishedFile, error) {
	userID, err := p.projectOwner(ctx, projectID)
	if err != nil {
		return artifact.PublishedFile{}, err
	}
	if skip, existing, err := p.rotateExisting(ctx, projectID, userID, filePath, data); err != nil {
		return artifact.PublishedFile{}, err
	} else if skip {
		return artifact.PublishedFile{ID: existing.ID, Path: existing.Path, MimeType: existing.MimeType, Size: int64(len(data))}, nil
	}
	item, _, err := p.space.UploadFile(ctx, projectID, userID, filePath, data, mimeType, models.SpaceVisibilityProject)
	if err != nil {
		return artifact.PublishedFile{}, err
	}
	return artifact.PublishedFile{ID: item.ID, Path: item.Path, MimeType: item.MimeType, Size: int64(len(data))}, nil
}

type artifactProjectLoader struct {
	db *gorm.DB
}

func (l artifactProjectLoader) LoadProjectInfo(ctx context.Context, projectID uuid.UUID) (artifact.ProjectInfo, error) {
	var project models.Project
	if err := l.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return artifact.ProjectInfo{}, err
	}
	return artifact.ProjectInfo{
		ID:          project.ID,
		Name:        project.Name,
		Description: project.Description,
		Language:    project.Language,
		SourceURL:   project.SourceURL,
	}, nil
}

type artifactCompletionProvider struct {
	inner generationruntime.CompletionProvider
}

func (p artifactCompletionProvider) Name() string {
	if p.inner == nil {
		return ""
	}
	return p.inner.Name()
}

func (p artifactCompletionProvider) Available() bool {
	return p.inner != nil && p.inner.Available()
}

func (p artifactCompletionProvider) Complete(ctx context.Context, req artifact.TextGenerationRequest) (artifact.TextGenerationResult, error) {
	if p.inner == nil {
		return artifact.TextGenerationResult{}, fmt.Errorf("completion provider is not configured")
	}
	result, err := p.inner.Complete(ctx, generationruntime.CompletionRequest{
		Model:        req.Model,
		SystemPrompt: req.SystemPrompt,
		UserPrompt:   req.UserPrompt,
	})
	if err != nil {
		return artifact.TextGenerationResult{}, err
	}
	return artifact.TextGenerationResult{Content: result.Content}, nil
}

type artifactParadigmLoader struct {
	db *gorm.DB
}

func (l artifactParadigmLoader) LoadWritingParadigm(ctx context.Context, projectID uuid.UUID, ref string) (artifact.ArtifactParadigm, error) {
	id, err := uuid.Parse(strings.TrimSpace(ref))
	if err != nil {
		return artifact.ArtifactParadigm{}, fmt.Errorf("invalid writing paradigm id: %w", err)
	}
	ownerID, err := l.projectOwner(ctx, projectID)
	if err != nil {
		return artifact.ArtifactParadigm{}, err
	}
	if p, ok, err := l.loadWritingParadigmVersion(ctx, ownerID, id); err != nil || ok {
		return p, err
	}
	return l.loadWritingParadigmTemplate(ctx, ownerID, id)
}

func (l artifactParadigmLoader) LoadDiagramParadigm(ctx context.Context, projectID uuid.UUID, ref string, engine string) (artifact.ArtifactParadigm, error) {
	id, err := uuid.Parse(strings.TrimSpace(ref))
	if err != nil {
		return artifact.ArtifactParadigm{}, fmt.Errorf("invalid diagram paradigm id: %w", err)
	}
	ownerID, err := l.projectOwner(ctx, projectID)
	if err != nil {
		return artifact.ArtifactParadigm{}, err
	}
	if p, ok, err := l.loadDiagramParadigmVersion(ctx, ownerID, id, engine); err != nil || ok {
		return p, err
	}
	return l.loadDiagramParadigmTemplate(ctx, ownerID, id, engine)
}

func (l artifactParadigmLoader) projectOwner(ctx context.Context, projectID uuid.UUID) (uuid.UUID, error) {
	var project models.Project
	if err := l.db.WithContext(ctx).Select("id", "owner_id").First(&project, "id = ?", projectID).Error; err != nil {
		return uuid.Nil, fmt.Errorf("load project owner for paradigm visibility: %w", err)
	}
	return project.OwnerID, nil
}

func (l artifactParadigmLoader) loadWritingParadigmVersion(ctx context.Context, ownerID uuid.UUID, versionID uuid.UUID) (artifact.ArtifactParadigm, bool, error) {
	type row struct {
		ID                 uuid.UUID
		Name               string
		BodyMarkdown       string
		VersionNo          int
		OwnerID            uuid.UUID
		Visibility         string
		PublishedVersionID *uuid.UUID
	}
	var r row
	err := l.db.WithContext(ctx).Table("document_template_versions v").
		Select("v.id, t.name, v.body_markdown, v.version_no, t.owner_id, t.visibility, t.published_version_id").
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.id = ? AND v.status = ? AND t.status = ?", versionID, models.DocumentTemplateStatusActive, models.DocumentTemplateStatusActive).
		First(&r).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return artifact.ArtifactParadigm{}, false, nil
	}
	if err != nil {
		return artifact.ArtifactParadigm{}, false, err
	}
	if r.OwnerID != ownerID {
		if r.Visibility != models.DocumentTemplateVisibilityPublic || r.PublishedVersionID == nil || *r.PublishedVersionID != r.ID {
			return artifact.ArtifactParadigm{}, true, fmt.Errorf("writing paradigm %s is not visible to project owner", versionID)
		}
	}
	return artifact.ArtifactParadigm{
		ID:    r.ID.String(),
		Title: fmt.Sprintf("%s v%d", r.Name, r.VersionNo),
		Body:  strings.TrimSpace(r.BodyMarkdown),
	}, true, nil
}

func (l artifactParadigmLoader) loadWritingParadigmTemplate(ctx context.Context, ownerID uuid.UUID, templateID uuid.UUID) (artifact.ArtifactParadigm, error) {
	var tmpl models.DocumentTemplate
	if err := l.db.WithContext(ctx).
		Where("id = ? AND status = ?", templateID, models.DocumentTemplateStatusActive).
		First(&tmpl).Error; err != nil {
		return artifact.ArtifactParadigm{}, fmt.Errorf("writing paradigm not found or not visible")
	}
	var versionID *uuid.UUID
	switch {
	case tmpl.OwnerID == ownerID:
		versionID = tmpl.DefaultVersionID
	case tmpl.Visibility == models.DocumentTemplateVisibilityPublic:
		versionID = tmpl.PublishedVersionID
	default:
		return artifact.ArtifactParadigm{}, fmt.Errorf("writing paradigm %s is not visible to project owner", templateID)
	}
	if versionID != nil {
		p, ok, err := l.loadWritingParadigmVersion(ctx, ownerID, *versionID)
		if err != nil || ok {
			return p, err
		}
	}
	var version models.DocumentTemplateVersion
	if tmpl.OwnerID != ownerID {
		return artifact.ArtifactParadigm{}, fmt.Errorf("writing paradigm %s has no published version", templateID)
	}
	if err := l.db.WithContext(ctx).Select("id", "body_markdown", "version_no").
		Where("template_id = ? AND status = ?", tmpl.ID, models.DocumentTemplateStatusActive).
		Order("version_no DESC").
		First(&version).Error; err != nil {
		return artifact.ArtifactParadigm{}, fmt.Errorf("writing paradigm %s has no active version: %w", templateID, err)
	}
	return artifact.ArtifactParadigm{
		ID:    version.ID.String(),
		Title: fmt.Sprintf("%s v%d", tmpl.Name, version.VersionNo),
		Body:  strings.TrimSpace(version.BodyMarkdown),
	}, nil
}

func (l artifactParadigmLoader) loadDiagramParadigmVersion(ctx context.Context, ownerID uuid.UUID, versionID uuid.UUID, engine string) (artifact.ArtifactParadigm, bool, error) {
	type row struct {
		ID                 uuid.UUID
		Name               string
		BodyMarkdown       string
		VersionNo          int
		Engine             string
		OwnerID            uuid.UUID
		Visibility         string
		PublishedVersionID *uuid.UUID
	}
	var r row
	err := l.db.WithContext(ctx).Table("diagram_template_versions v").
		Select("v.id, t.name, v.body_markdown, v.version_no, t.engine, t.owner_id, t.visibility, t.published_version_id").
		Joins("JOIN diagram_templates t ON t.id = v.template_id").
		Where("v.id = ? AND v.status = ? AND t.status = ?", versionID, models.DiagramTemplateStatusActive, models.DiagramTemplateStatusActive).
		First(&r).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return artifact.ArtifactParadigm{}, false, nil
	}
	if err != nil {
		return artifact.ArtifactParadigm{}, false, err
	}
	if !strings.EqualFold(strings.TrimSpace(engine), strings.TrimSpace(r.Engine)) {
		return artifact.ArtifactParadigm{}, true, fmt.Errorf("diagram paradigm %s engine mismatch: got %s want %s", versionID, r.Engine, engine)
	}
	if r.OwnerID != ownerID {
		if r.Visibility != models.DiagramTemplateVisibilityPublic || r.PublishedVersionID == nil || *r.PublishedVersionID != r.ID {
			return artifact.ArtifactParadigm{}, true, fmt.Errorf("diagram paradigm %s is not visible to project owner", versionID)
		}
	}
	return artifact.ArtifactParadigm{
		ID:    r.ID.String(),
		Title: fmt.Sprintf("%s v%d", r.Name, r.VersionNo),
		Body:  strings.TrimSpace(r.BodyMarkdown),
	}, true, nil
}

func (l artifactParadigmLoader) loadDiagramParadigmTemplate(ctx context.Context, ownerID uuid.UUID, templateID uuid.UUID, engine string) (artifact.ArtifactParadigm, error) {
	var tmpl models.DiagramTemplate
	if err := l.db.WithContext(ctx).
		Where("id = ? AND status = ?", templateID, models.DiagramTemplateStatusActive).
		First(&tmpl).Error; err != nil {
		return artifact.ArtifactParadigm{}, fmt.Errorf("diagram paradigm not found or not visible")
	}
	if !strings.EqualFold(strings.TrimSpace(engine), strings.TrimSpace(tmpl.Engine)) {
		return artifact.ArtifactParadigm{}, fmt.Errorf("diagram paradigm %s engine mismatch: got %s want %s", templateID, tmpl.Engine, engine)
	}
	var versionID *uuid.UUID
	switch {
	case tmpl.OwnerID == ownerID:
		versionID = tmpl.DefaultVersionID
	case tmpl.Visibility == models.DiagramTemplateVisibilityPublic:
		versionID = tmpl.PublishedVersionID
	default:
		return artifact.ArtifactParadigm{}, fmt.Errorf("diagram paradigm %s is not visible to project owner", templateID)
	}
	if versionID != nil {
		p, ok, err := l.loadDiagramParadigmVersion(ctx, ownerID, *versionID, engine)
		if err != nil || ok {
			return p, err
		}
	}
	var version models.DiagramTemplateVersion
	if tmpl.OwnerID != ownerID {
		return artifact.ArtifactParadigm{}, fmt.Errorf("diagram paradigm %s has no published version", templateID)
	}
	if err := l.db.WithContext(ctx).Select("id", "body_markdown", "version_no").
		Where("template_id = ? AND status = ?", tmpl.ID, models.DiagramTemplateStatusActive).
		Order("version_no DESC").
		First(&version).Error; err != nil {
		return artifact.ArtifactParadigm{}, fmt.Errorf("diagram paradigm %s has no active version: %w", templateID, err)
	}
	return artifact.ArtifactParadigm{
		ID:    version.ID.String(),
		Title: fmt.Sprintf("%s v%d", tmpl.Name, version.VersionNo),
		Body:  strings.TrimSpace(version.BodyMarkdown),
	}, nil
}

type artifactDiagramPublisher struct {
	db  *gorm.DB
	svc *diagramsetapi.Service
}

func (p artifactDiagramPublisher) PublishDiagram(ctx context.Context, projectID uuid.UUID, name string, description string, engine string, source string, tags []string) (artifact.DiagramAsset, error) {
	var project models.Project
	if err := p.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		return artifact.DiagramAsset{}, err
	}
	tagInputs := make([]diagramsetapi.DiagramTagInput, 0, len(tags))
	for _, tag := range tags {
		tagInputs = append(tagInputs, diagramsetapi.DiagramTagInput{Tag: tag, Weight: 1})
	}
	diagram, err := p.svc.CreateAIGenerated(diagramsetapi.CreateDiagramSetRequest{
		Name:        name,
		Engine:      engine,
		Source:      source,
		Description: description,
		Tags:        tagInputs,
	}, project.OwnerID)
	if err != nil {
		return artifact.DiagramAsset{}, err
	}
	version, err := p.svc.CreateVersion(project.OwnerID, diagram.ID, diagramsetapi.CreateDiagramSetVersionRequest{
		Title:             name,
		SystemPrompt:      "Code Scalpel artifact diagram track",
		InstructionPrompt: description,
		ContentSchema:     json.RawMessage(`{}`),
		TemplateBody:      source,
		ContentJSON:       json.RawMessage(`{}`),
		ThemeConfig:       json.RawMessage(`{}`),
		ValidationRules:   json.RawMessage(`{}`),
		IsDefault:         true,
	})
	if err != nil {
		return artifact.DiagramAsset{}, err
	}
	binding := models.CodesetDiagramSet{
		ProjectID:    projectID,
		DiagramSetID: diagram.ID,
		VersionID:    &version.ID,
		UserID:       project.OwnerID,
		BindingType:  "artifact",
		Description:  description,
		Tags:         `["artifact","architecture"]`,
	}
	if err := p.db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).Create(&binding).Error; err != nil {
		return artifact.DiagramAsset{}, err
	}
	return artifact.DiagramAsset{ID: diagram.ID, Version: version.ID, Name: diagram.Name, Engine: diagram.Engine}, nil
}

func buildArtifactHandlers(db *gorm.DB, cfg *config.Config, runtimeStore *runtimeconfig.Store, neo4jClient *neo4jclient.Client, s3 *s3client.Client) map[models.ArtifactTrack]artifact.Handler {
	var embeddingGraph artifact.EmbeddingGraph
	var lexiconGraph lexicon.GraphReader
	if neo4jClient != nil {
		embeddingGraph = artifact.NewNeo4jEmbeddingGraph(neo4jClient)
		lexiconGraph = lexicon.NewNeo4jGraphReader(neo4jClient)
	}

	snapshot, err := runtimeStore.Effective(context.Background())
	if err != nil {
		slog.Warn("failed to load runtime AI config; falling back to environment", "error", err)
		snapshot = runtimeconfig.EnvSnapshot(cfg)
	}
	embeddingProvider := runtimeconfig.NewDynamicEmbeddingProvider(runtimeStore)
	llmProvider := runtimeconfig.NewDynamicCompletionProvider(runtimeStore)
	lexiconModel := snapshot.Generation.Model
	lexiconEngine := lexicon.NewEngine(db, lexiconGraph, llmProvider, lexiconModel).
		WithSymbolGlossaryOptions(lexicon.SymbolGlossaryOptions{
			FileLimit: cfg.Worker.LexiconSymbolFileLimit,
			TermLimit: cfg.Worker.LexiconSymbolTermLimit,
		})
	if s3 != nil {
		lexiconEngine.WithSourceFileProvider(lexiconSourceFileProvider{svc: filesapi.NewService(filesapi.NewGormRepository(db), s3)})
	}
	lexiconStore := lexicon.NewStore(db)
	spacePublisher := artifactSpacePublisher{
		db:    db,
		space: spaceapi.NewService(spaceapi.NewGormRepository(db), s3, nil),
	}
	projectLoader := artifactProjectLoader{db: db}
	projectEvidence := artifact.NewNeo4jProjectStructureLoader(neo4jClient)
	textProvider := artifactCompletionProvider{inner: llmProvider}
	diagramPublisher := artifactDiagramPublisher{db: db, svc: diagramsetapi.NewService(diagramsetapi.NewGormRepository(db))}
	paradigmLoader := artifactParadigmLoader{db: db}

	// 切片2（task 202606220439）：profile 写作前检索代表性真实源码进上下文。
	// 复用 RAG 既有能力：HybridRetriever（向量+全文+图邻居，embedding 不可用时降级）+
	// ContextAssembler（经 files.Service 取真实源码片段、产 file:line）。neo4j+s3 齐备才接。
	var codeContext artifact.CodeContextProvider
	if neo4jClient != nil && s3 != nil {
		graphReadModel := readmodel.NewNeo4j(neo4jClient)
		codeContext = ragCodeContextProvider{
			retriever: rag.NewHybridRetriever(graphReadModel.SearchReader(), embeddingProvider),
			assembler: rag.NewContextAssembler(filesapi.NewService(filesapi.NewGormRepository(db), s3), graphReadModel.ParentEntityReader(), 12000),
			topK:      6,
			maxTotal:  24,
		}
	}

	return map[models.ArtifactTrack]artifact.Handler{
		models.ArtifactTrackEnrich: artifact.NewEnrichmentHandler(embeddingGraph, artifact.AdaptGenerationEmbeddingProvider(embeddingProvider), 2).
			WithBudget(cfg.Worker.ArtifactEnrichMaxCandidates, cfg.Worker.ArtifactEnrichDeadlineHeadroom),
		models.ArtifactTrackLexicon: artifact.NewLexiconHandler(lexiconEngineAdapter{engine: lexiconEngine}).WithExports(lexiconStore, spacePublisher),
		models.ArtifactTrackProfile: artifact.NewProfileHandler(projectLoader, textProvider, lexiconModel, spacePublisher).
			WithProjectEvidence(projectEvidence).
			WithParadigmLoader(paradigmLoader).
			WithCodeContext(codeContext),
		models.ArtifactTrackDiagram: artifact.NewDiagramHandler(projectLoader, textProvider, lexiconModel, spacePublisher, diagramPublisher).
			WithProjectEvidence(projectEvidence).
			WithParadigmLoader(paradigmLoader),
	}
}

// ragCodeContextProvider 把 RAG 检索 + 源码装配适配成 artifact.CodeContextProvider：
// 多 seed 查询各跑 HybridRetriever，跨查询按 EntityID 去重、总量截断，再由 ContextAssembler
// 取真实源码片段装配成可注入 prompt 的上下文串（含 file:line）。fail-open：单查询出错跳过、
// 全空返回空串（不阻断 profile 生成）。task 202606220439（profile 切片2）。
type ragCodeContextProvider struct {
	retriever *rag.HybridRetriever
	assembler *rag.ContextAssembler
	topK      int
	maxTotal  int
}

func (p ragCodeContextProvider) RetrieveSourceContext(ctx context.Context, projectID string, queries []string) (string, error) {
	if p.retriever == nil || p.assembler == nil || len(queries) == 0 {
		return "", nil
	}
	topK := p.topK
	if topK <= 0 {
		topK = 6
	}
	maxTotal := p.maxTotal
	if maxTotal <= 0 {
		maxTotal = 24
	}
	seen := make(map[string]bool)
	merged := make([]rag.RetrievalResult, 0, maxTotal)
	for _, q := range queries {
		if len(merged) >= maxTotal {
			break
		}
		results, _, err := p.retriever.Retrieve(ctx, projectID, q, topK)
		if err != nil {
			continue // fail-open per query
		}
		for i := range results {
			r := results[i]
			if r.EntityID == "" || seen[r.EntityID] {
				continue
			}
			seen[r.EntityID] = true
			merged = append(merged, r)
			if len(merged) >= maxTotal {
				break
			}
		}
	}
	if len(merged) == 0 {
		return "", nil
	}
	return p.assembler.Assemble(ctx, projectID, merged, "")
}

type lexiconSourceFileProvider struct {
	svc *filesapi.Service
}

func (p lexiconSourceFileProvider) ListProjectFiles(ctx context.Context, projectID string) ([]lexicon.SourceFileEntry, int, int, error) {
	files, totalFiles, totalDirs, err := p.svc.GetTreeFlat(ctx, projectID)
	if err != nil {
		return nil, 0, 0, err
	}
	entries := make([]lexicon.SourceFileEntry, len(files))
	for i, file := range files {
		entries[i] = lexicon.SourceFileEntry{
			Path:  file.Path,
			Name:  file.Name,
			IsDir: file.IsDir,
			Size:  file.Size,
		}
	}
	return entries, totalFiles, totalDirs, nil
}

func (p lexiconSourceFileProvider) GetContentByProjectID(ctx context.Context, projectID, filePath string) (string, error) {
	return p.svc.GetContentByProjectID(ctx, projectID, filePath)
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
