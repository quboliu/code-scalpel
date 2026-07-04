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
	"strings"
	"syscall"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap"
	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/database"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/cache"
	"github.com/quboliu/code-scalpel/backend/pkg/events"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"

	"gorm.io/gorm"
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

	// task 202605240923-space-storage-m1-foundations: enable ltree extension
	// BEFORE AutoMigrate so the path_ltree column / GIST index can be added.
	if err := bootstrap.EnsureLtreeExtension(db); err != nil {
		slog.Error("Failed to ensure ltree extension", "error", err)
		os.Exit(1)
	}

	// task 202605241104-space-storage-followups bug fix: rename
	// project_space_blobs.object_e_tag → object_etag if the legacy name
	// slipped through on first deploy. Must run BEFORE AutoMigrate so GORM
	// doesn't end up with two columns (the old wrong one + a fresh good one).
	// Idempotent — no-op when the table doesn't exist yet (first deploy)
	// or when only the good column is present.
	if err := bootstrap.RenameBlobETagColumn(db); err != nil {
		slog.Error("Failed to rename blob object_etag column", "error", err)
		os.Exit(1)
	}

	// task 202605191058: rename generation_runs / card_decks template_id columns
	// to diagram_set_id BEFORE AutoMigrate so GORM sees the new schema directly.
	if err := bootstrap.MigrateTemplateColumnsToDiagramSet(db); err != nil {
		slog.Error("Failed to migrate template_id columns to diagram_set_id", "error", err)
		os.Exit(1)
	}

	// task 202605200006: rename template_categories table to diagram_set_categories
	// BEFORE AutoMigrate so GORM matches the renamed DiagramSetCategory model.
	if err := bootstrap.RenameTemplateCategoriesTable(db); err != nil {
		slog.Error("Failed to rename template_categories table", "error", err)
		os.Exit(1)
	}

	// task 202605200632-unify-skill-set: rename card_decks → skills (and its
	// synthesis_prompt / agent_sessions.card_deck_id columns) BEFORE AutoMigrate
	// so GORM matches the unified Skill / AgentSession models.
	if err := bootstrap.MigrateCardDeckToSkill(db); err != nil {
		slog.Error("Failed to migrate card_decks to skills", "error", err)
		os.Exit(1)
	}

	// task 202606112224-m2-lexicon-symbol-glossary: split lexicon rows into
	// concept and symbol domains before AutoMigrate reconciles the model index.
	if err := bootstrap.MigrateLexiconEntryKind(db); err != nil {
		slog.Error("Failed to migrate lexicon entry_kind", "error", err)
		os.Exit(1)
	}

	// Auto-migrate database schema
	if err := db.AutoMigrate(
		&models.User{},
		&models.Project{},
		&models.Job{},
		&models.AnalysisRun{},
		&models.ProjectFileFingerprint{},
		&models.ArtifactRun{},
		&models.LexiconTerm{},
		&models.GraphInsightSnapshot{},
		&models.GraphMapEntityInsight{},
		&models.DiagramSetCategory{},
		&models.GenerationRun{},
		&models.GenerationContextItem{},
		&models.GenerationArtifact{},
		&models.GenerationFeedback{},
		&models.ProfileUpload{},
		&models.Skill{},
		&models.AgentSession{},
		&models.AgentStep{},
		&models.AgentTraceEvent{},
		&models.AgentTraceEdge{},
		&models.DLPScanRun{},
		&models.DLPFinding{},
		// AdvisorConversation 表已退役(ADR 0016 Step 8):会话头收口到统一 store(surface=cody)
		// 后 drop,不再 AutoMigrate(模型结构体保留作 advisor API 展示 DTO,见 codyHeadToAdvisor)。
		// AdvisorMessage 表已退役(ADR 0016 Step 5):消息全量迁移到统一 store 后 drop,
		// 不再 AutoMigrate(模型结构体保留作 GetConversation 的展示 DTO)。
		// task 202606030517-cody-conversation-memory（ADR 0016 §一/二/五）：
		// 统一全轨迹会话存储——Conversation 树根 + Message 全轨迹消息。
		&models.Conversation{},
		&models.Message{},
		&models.DocumentCollection{},
		&models.Document{},
		&models.DocumentTemplate{},
		&models.DocumentTemplateVersion{},
		&models.DocumentRevision{},
		&models.DocumentChangeProposal{},
		&models.DocumentCollaborator{},
		&models.DocumentCommentThread{},
		&models.DocumentComment{},
		&models.DocCreationPlan{},
		&models.DocCreationPreset{},
		&models.DocWebSearchRun{},
		&models.DocWebSnapshot{},
		// Task 202605240500-doc-collections-pr2：标签元信息（namespace / color）
		&models.TagMetadata{},
		&models.GraphBookmark{},
		&models.CodeAnnotation{},
		&models.ProjectSpaceItem{},
		&models.ProjectSpaceRevision{},
		&models.ProjectSpaceProfileGroup{},
		&models.ProjectSpaceProfileJob{},
		// task 202605240923-space-storage-m1-foundations: CAS blob row.
		&models.ProjectSpaceBlob{},
		// task 202605241047-space-storage-m2-collab: Yjs collab snapshot row.
		&models.ProjectSpaceCollabDoc{},
		// Draw V3: Diagram Sets domain
		&models.DiagramSet{},
		&models.DiagramTag{},
		&models.DiagramEmbedding{},
		&models.DiagramIndexJob{},
		// templates → diagram-sets fusion (task 202605182307)
		&models.DiagramSetVersion{},
		&models.DiagramSetExtraction{},
		&models.CodesetDiagramSet{},
		// Studio task 202606010014 / S7：用户级标签 + 每类型成员 join 表。
		&models.StudioLabel{},
		&models.LabelDiagramSet{},
		&models.LabelDocument{},
		// Studio workspace tree（ADR-0005 前端创作工作台）：per-user 文件夹树，
		// 叠加在 documents / diagram_sets 之上。
		&models.StudioNode{},
		// task 202606012100-phase-c-aggregation: 图范式 Slice 2（DiagramTemplate + version）
		&models.DiagramTemplate{},
		&models.DiagramTemplateVersion{},
		// task 202606100327-cody-routine-scheduler（ADR 0017）：定时例程 + 运行
		&models.Routine{},
		&models.RoutineRun{},
		&models.Memory{},
		&models.PlatformEvent{},
		&models.EventSubscription{},
		&models.Script{},
		&models.Hook{},
		&models.RuntimeConfig{},
		// task 202606130151-graph-map-visualization（ADR 0023）：地图瓦片 + manifest + 版本指针
		&models.GraphMapTile{},
		&models.GraphMapManifest{},
		&models.GraphMapVersion{},
	); err != nil {
		slog.Error("Failed to migrate database", "error", err)
		os.Exit(1)
	}
	slog.Info("Database migration completed")
	eventPublisher := events.NewPublisher(db)
	assets.SetEventPublisher(eventPublisher)
	routine.SetEventPublisher(eventPublisher)

	// task 202606030517-cody-conversation-memory step 6b: backfill legacy Cody
	// (advisor_messages) history into the unified conversation store. Idempotent +
	// non-fatal — a failure logs and continues (advisor read falls back to the
	// legacy table). Must run AFTER AutoMigrate (depends on conversations/messages).
	if err := bootstrap.BackfillAdvisorToUnified(db); err != nil {
		slog.Warn("Failed to backfill advisor history to unified store", "error", err)
	}
	// task step 7 头行迁移：给 step6 后、头行迁移前创建的 cody 统一会话回填标题
	// （loop 建头行不带 title）。幂等、不 clobber 非空 title。
	if err := bootstrap.BackfillCodyConversationTitles(db); err != nil {
		slog.Warn("Failed to backfill cody conversation titles", "error", err)
	}
	// task step 5 退役旧路：消息全量迁移到统一 store 后,drop 旧 advisor_messages 表
	// （幂等 IF EXISTS；coverage 已校验为 0 缺口）。必须在两个 backfill 之后跑。
	if err := bootstrap.DropAdvisorMessagesTable(db); err != nil {
		slog.Warn("Failed to drop legacy advisor_messages table", "error", err)
	}
	// task step 8 退役旧路：会话头收口到统一 store 后,drop 旧 advisor_conversations 表
	// （幂等 IF EXISTS；真实 DB coverage 已校验为 0 缺口）。必须在两个 backfill 之后跑；
	// drop 后两 backfill 由 HasTable 守卫天然 no-op。
	if err := bootstrap.DropAdvisorConversationsTable(db); err != nil {
		slog.Warn("Failed to drop legacy advisor_conversations table", "error", err)
	}

	if err := bootstrap.MigrateDocumentPublishedRevision(db); err != nil {
		slog.Error("Failed to migrate document published revision", "error", err)
		os.Exit(1)
	}

	if err := bootstrap.MigrateStudioLabels(db); err != nil {
		slog.Error("Failed to migrate studio labels", "error", err)
		os.Exit(1)
	}

	// task 202606012000-phase-b-asset-modules: market fork —— diagram fork 血缘列。
	if err := bootstrap.MigrateDiagramFork(db); err != nil {
		slog.Error("Failed to migrate diagram fork column", "error", err)
		os.Exit(1)
	}

	// task 202606012100-phase-c-aggregation: Slice 3 —— DiagramSet↔图范式绑定列。
	if err := bootstrap.MigrateDiagramParadigmBinding(db); err != nil {
		slog.Error("Failed to migrate diagram paradigm binding column", "error", err)
		os.Exit(1)
	}

	// task 202606021800-market-reference: 借用图范式 body 快照兜底列。
	if err := bootstrap.MigrateDiagramParadigmReference(db); err != nil {
		slog.Error("Failed to migrate diagram paradigm reference snapshot columns", "error", err)
		os.Exit(1)
	}

	if err := bootstrap.MigrateDiagramIR(db); err != nil {
		slog.Error("Failed to migrate diagram IR columns", "error", err)
		os.Exit(1)
	}

	// task 202606012200-phase-c2-promote: Space 文件按需提升为独立 Document 的溯源列。
	if err := bootstrap.MigrateDocumentSourceSpaceItem(db); err != nil {
		slog.Error("Failed to migrate document source_space_item_id column", "error", err)
		os.Exit(1)
	}

	// task 202606050500: 清理早期被误接入的「画像卡」脏文档（profile-card 中/英）。
	if err := bootstrap.PurgeProfileCardDocuments(db); err != nil {
		slog.Error("Failed to purge promoted profile-card documents", "error", err)
		os.Exit(1)
	}

	if err := bootstrap.MigrateProfileCardJobs(db); err != nil {
		slog.Error("Failed to migrate profile card job indexes", "error", err)
		os.Exit(1)
	}

	// task 202606121148-profile-card-unification: readme 文轨更名 profile（与 Profile
	// Card 合一），迁移 artifact_runs.track 与 jobs.job_type 历史值。
	if err := bootstrap.MigrateArtifactReadmeToProfile(db); err != nil {
		slog.Error("Failed to migrate artifact readme track to profile", "error", err)
		os.Exit(1)
	}

	if err := bootstrap.MigrateJobQueueFairness(db); err != nil {
		slog.Error("Failed to migrate job queue fairness metadata", "error", err)
		os.Exit(1)
	}

	// task 202606090513: 可见性词表收敛 system→public + 死档 project→private（ADR 0013 Slice 2b）。
	if err := bootstrap.MigrateVisibilityCollapse(db); err != nil {
		slog.Error("Failed to migrate visibility collapse", "error", err)
		os.Exit(1)
	}

	if err := bootstrap.MigrateSpaceItemPathIndex(db); err != nil {
		slog.Error("Failed to migrate project space item path unique index", "error", err)
		os.Exit(1)
	}

	// task 202605240923-space-storage-m1-foundations: install ltree GIST index +
	// CAS blob partial indexes. Must run AFTER AutoMigrate created the columns.
	if err := bootstrap.MigrateSpaceLtreeIndex(db); err != nil {
		slog.Error("Failed to migrate space ltree GIST index", "error", err)
		os.Exit(1)
	}
	if err := bootstrap.MigrateSpaceBlobStatePartialIndex(db); err != nil {
		slog.Error("Failed to migrate space blob state partial index", "error", err)
		os.Exit(1)
	}

	// task 202605192312 (M7): physically drop the retired templates tables.
	// Runs after AutoMigrate so the (now removed) models cannot recreate them.
	if err := bootstrap.DropLegacyTemplateTables(db); err != nil {
		slog.Error("Failed to drop legacy template tables", "error", err)
		os.Exit(1)
	}

	// task 202606110845-m1-asset-core-adr（ADR 0019）S1：统一资产内核地基。
	// 平台系统账户 + 四张资产表 owner_id NOT NULL 收敛。必须在 AutoMigrate 之后、
	// builtin 资产 seed 之前运行（seed 创建的 builtin 行需取平台账户作 owner）。
	// 任一步骤或对等断言失败即 fail-closed 拒绝启动，不带病服务。
	if err := assetcore.Run(db); err != nil {
		slog.Error("Failed to run asset-core migrations", "error", err)
		os.Exit(1)
	}

	// Align diagram_embeddings.vector column width with EMBEDDING_DIMENSIONS.
	// Empty table → safe to ALTER; non-empty table with dim mismatch → fatal
	// (operator must drop/dump before changing dim; we don't silently cast,
	// because pgvector has no lossless cross-dim cast).
	if err := ensureVectorDim(db, "diagram_embeddings", "vector", cfg.Embedding.Dimensions); err != nil {
		slog.Error("Vector column dim alignment failed", "error", err)
		os.Exit(1)
	}
	if err := ensureVectorDim(db, "memories", "embedding", memorycore.EmbeddingDimensions); err != nil {
		slog.Error("Memory vector column dim alignment failed", "error", err)
		os.Exit(1)
	}
	if err := memorycore.EnsurePostgresIndexes(db); err != nil {
		slog.Error("Memory index migration failed", "error", err)
		os.Exit(1)
	}
	platformOwnerID, err := assetcore.PlatformOwnerID(db)
	if err != nil {
		slog.Error("Failed to load platform owner for memory migration", "error", err)
		os.Exit(1)
	}
	if err := bootstrap.CleanupLegacyGlobalMemoryOwner(db); err != nil {
		slog.Error("Legacy global memory owner cleanup failed", "error", err)
		os.Exit(1)
	}
	if result, err := memorycore.NewStore(db, nil).ImportLegacyGlobal(context.Background(), cfg.Agent.MemoryBasePath, platformOwnerID); err != nil {
		slog.Error("Legacy memory import failed", "error", err, "files", result.Files, "imported", result.Imported, "existing", result.Existing)
		os.Exit(1)
	} else if result.Files > 0 {
		slog.Info("Legacy memory import completed", "files", result.Files, "imported", result.Imported, "existing", result.Existing)
	}

	if err := bootstrap.EnsureDemoUser(db, cfg.DemoUser); err != nil {
		slog.Error("Failed to ensure demo user", "error", err)
		os.Exit(1)
	}

	// Seed builtin diagram sets + markdown documents from the embedded
	// internal/bootstrap/templates/ content. Idempotent; non-fatal on error.
	if cfg.DemoUser.Email != "" {
		var demoUser models.User
		if err := db.Where("email = ?", cfg.DemoUser.Email).First(&demoUser).Error; err != nil {
			slog.Warn("Skipping builtin content seeding: demo user lookup failed",
				"email", cfg.DemoUser.Email, "error", err)
		} else {
			// task 202605181126 修正：图源进 diagram_sets，markdown 仍进 documents
			// （上个任务 202605181059 把图源 fenced 进 documents 是需求理解错误）
			if err := bootstrap.EnsureBuiltinDiagramSetsFromTemplates(db); err != nil {
				slog.Warn("Failed to seed builtin diagram sets from templates", "error", err)
			}
			// task 202605201028：先合并历史「框架/示例」配对文档，再跑（已修正为
			// 每主题单篇的）markdown 种子，避免种子又建出第三篇。
			if err := bootstrap.MergeDocFrameworkExample(db); err != nil {
				slog.Warn("Failed to merge framework/example documents", "error", err)
			}
			if err := bootstrap.MigrateMarkdownTemplatesToCollections(db, demoUser.ID); err != nil {
				slog.Warn("Failed to migrate markdown templates to collections", "error", err)
			}
		}
	}

	if err := bootstrap.BackfillDocumentFrameworks(db); err != nil {
		slog.Warn("Backfill document frameworks failed", "error", err)
	}

	if err := bootstrap.EnsureSystemSkills(db); err != nil {
		slog.Warn("Failed to seed system skills", "error", err)
	}

	if err := bootstrap.EnsureSystemDocumentTemplates(db); err != nil {
		slog.Warn("Failed to seed system document templates", "error", err)
	}

	if err := bootstrap.EnsureSystemDiagrams(db); err != nil {
		slog.Warn("Failed to seed system diagram sets", "error", err)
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
			// task: UI 重设计 5 路探索隔离栈 —— Go-only seed 开关。
			// CS_DEMO_SEED_LANGS（逗号分隔，如 "gin"）限定只 seed 指定语言的
			// demo codeset；留空（默认）= seed 全部，保持主栈/生产行为不变。
			// 别名：go == gin。
			seedLangs := func() map[string]bool {
				raw := strings.TrimSpace(os.Getenv("CS_DEMO_SEED_LANGS"))
				if raw == "" {
					return nil // nil = seed 全部
				}
				set := map[string]bool{}
				for _, p := range strings.Split(raw, ",") {
					p = strings.ToLower(strings.TrimSpace(p))
					if p == "go" {
						p = "gin"
					}
					if p != "" {
						set[p] = true
					}
				}
				return set
			}()
			shouldSeed := func(lang string) bool { return seedLangs == nil || seedLangs[lang] }

			if shouldSeed("gin") {
				if result, err := bootstrap.EnsureGinDemoCodeset(ctx, db, s3Client, cfg.DemoUser); err != nil {
					slog.Warn("Failed to seed gin demo codeset", "error", err)
				} else if result.SkippedReason != "" {
					slog.Info("Skipped gin demo codeset bootstrap", "reason", result.SkippedReason)
				}
			}
			if shouldSeed("java") {
				if result, err := bootstrap.EnsureJavaDemoCodeset(ctx, db, s3Client, cfg.DemoUser); err != nil {
					slog.Warn("Failed to seed java demo codeset", "error", err)
				} else if result.SkippedReason != "" {
					slog.Info("Skipped java demo codeset bootstrap", "reason", result.SkippedReason)
				}
			}
			if shouldSeed("rust") {
				if result, err := bootstrap.EnsureRustDemoCodeset(ctx, db, s3Client, cfg.DemoUser); err != nil {
					slog.Warn("Failed to seed rust demo codeset", "error", err)
				} else if result.SkippedReason != "" {
					slog.Info("Skipped rust demo codeset bootstrap", "reason", result.SkippedReason)
				}
			}
			if shouldSeed("c") {
				if result, err := bootstrap.EnsureCDemoCodeset(ctx, db, s3Client, cfg.DemoUser); err != nil {
					slog.Warn("Failed to seed c demo codeset", "error", err)
				} else if result.SkippedReason != "" {
					slog.Info("Skipped c demo codeset bootstrap", "reason", result.SkippedReason)
				}
			}
			if shouldSeed("cpp") {
				if result, err := bootstrap.EnsureCppDemoCodeset(ctx, db, s3Client, cfg.DemoUser); err != nil {
					slog.Warn("Failed to seed cpp demo codeset", "error", err)
				} else if result.SkippedReason != "" {
					slog.Info("Skipped cpp demo codeset bootstrap", "reason", result.SkippedReason)
				}
			}
			if shouldSeed("python") {
				if result, err := bootstrap.EnsurePythonDemoCodeset(ctx, db, s3Client, cfg.DemoUser); err != nil {
					slog.Warn("Failed to seed python demo codeset", "error", err)
				} else if result.SkippedReason != "" {
					slog.Info("Skipped python demo codeset bootstrap", "reason", result.SkippedReason)
				}
			}
			if shouldSeed("typescript") {
				if result, err := bootstrap.EnsureTypescriptDemoCodeset(ctx, db, s3Client, cfg.DemoUser); err != nil {
					slog.Warn("Failed to seed typescript demo codeset", "error", err)
				} else if result.SkippedReason != "" {
					slog.Info("Skipped typescript demo codeset bootstrap", "reason", result.SkippedReason)
				}
			}
			if result, err := bootstrap.EnsureDemoAccountSeedAssets(ctx, db, s3Client, cfg.DemoUser); err != nil {
				slog.Warn("Failed to seed demo account assets", "error", err)
			} else if result.SkippedReason != "" {
				slog.Info("Skipped demo account assets bootstrap", "reason", result.SkippedReason, "root", result.Root)
			} else if result.Codesets > 0 || result.Uploaded > 0 || result.JobsCreated > 0 {
				slog.Info("Demo account assets bootstrap completed",
					"root", result.Root,
					"owner_email", result.OwnerEmail,
					"codesets", result.Codesets,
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
		os.Exit(1)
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

// ensureVectorDim aligns a pgvector column's declared dimension with want.
// pgvector stores the declared dim in pg_attribute.atttypmod directly (no
// header offset); typmod = -1 means "no dim declared" (the model-side tag
// "vector" without (N) — see internal/models/diagram_set.go::DiagramEmbedding).
//
// If the table is empty we ALTER unconditionally; if non-empty we refuse,
// because pgvector has no lossless cross-dim cast and silent truncation /
// padding would corrupt cosine similarity results.
func ensureVectorDim(db *gorm.DB, table, column string, want int) error {
	var cur int
	err := db.Raw(`
        SELECT COALESCE(atttypmod, -1)
        FROM pg_attribute
        WHERE attrelid = ?::regclass AND attname = ? AND NOT attisdropped
    `, table, column).Scan(&cur).Error
	if err != nil {
		return fmt.Errorf("read %s.%s typmod: %w", table, column, err)
	}
	if cur == want {
		slog.Info("Vector column dim already aligned",
			"table", table, "column", column, "dim", want)
		return nil
	}
	var rows int64
	if err := db.Table(table).Count(&rows).Error; err != nil {
		return fmt.Errorf("count rows in %s: %w", table, err)
	}
	if rows > 0 {
		return fmt.Errorf(
			"vector dim mismatch in %s.%s (current=%d, want=%d) but table has %d rows; "+
				"refusing to ALTER to avoid data loss — drop or dump the table manually, then restart",
			table, column, cur, want, rows,
		)
	}
	sql := fmt.Sprintf("ALTER TABLE %s ALTER COLUMN %s TYPE vector(%d)", table, column, want)
	if err := db.Exec(sql).Error; err != nil {
		return fmt.Errorf("alter %s.%s to vector(%d): %w", table, column, want, err)
	}
	slog.Info("Vector column dim aligned",
		"table", table, "column", column, "from", cur, "to", want)
	return nil
}
