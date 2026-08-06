package migrate

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/quboliu/code-scalpel/backend/internal/bootstrap"
	"github.com/quboliu/code-scalpel/backend/internal/bootstrap/assetcore"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	memorycore "github.com/quboliu/code-scalpel/backend/pkg/memory"

	"gorm.io/gorm"
)

// RegistryOptions carries the small amount of runtime configuration needed by
// legacy startup migrations that already depended on server config in main.go.
type RegistryOptions struct {
	DiagramEmbeddingDimensions int
	LegacyMemoryBasePath       string

	// AdminEmails 是平台管理员白名单（task 202607120521 / R9），来自 ADMIN_EMAILS。
	// 留空 = 无管理员 = 全局配置写入端点 fail-closed 403。
	AdminEmails []string
}

// AllMigrations returns the complete ordered Postgres migration chain.
func AllMigrations(opts RegistryOptions) []Migration {
	return []Migration{
		{ID: "0001_drop_legacy_document_collection_slug_index", Run: execSQL("DROP INDEX IF EXISTS idx_document_collections_slug")},
		{ID: "0002_create_pgvector_extension", Run: execSQL("CREATE EXTENSION IF NOT EXISTS vector")},
		{ID: "0003_ensure_ltree_extension", Run: bootstrap.EnsureLtreeExtension},
		{ID: "0004_rename_blob_etag_column", Run: bootstrap.RenameBlobETagColumn},
		{ID: "0005_template_columns_to_diagram_set", Run: bootstrap.MigrateTemplateColumnsToDiagramSet},
		{ID: "0006_rename_template_categories_table", Run: bootstrap.RenameTemplateCategoriesTable},
		{ID: "0007_card_deck_to_skill", Run: bootstrap.MigrateCardDeckToSkill},
		{ID: "0008_lexicon_entry_kind_split", Run: bootstrap.MigrateLexiconEntryKind},

		{ID: "0100_gorm_automigrate", Run: runAutoMigrate},

		{ID: "0101_backfill_advisor_to_unified", Run: bootstrap.BackfillAdvisorToUnified},
		{ID: "0102_backfill_cody_conversation_titles", Run: bootstrap.BackfillCodyConversationTitles},
		{ID: "0103_drop_advisor_messages_table", Run: bootstrap.DropAdvisorMessagesTable},
		{ID: "0104_drop_advisor_conversations_table", Run: bootstrap.DropAdvisorConversationsTable},
		{ID: "0105_document_published_revision", Run: bootstrap.MigrateDocumentPublishedRevision},
		{ID: "0106_studio_labels", Run: bootstrap.MigrateStudioLabels},
		{ID: "0107_diagram_fork", Run: bootstrap.MigrateDiagramFork},
		{ID: "0110_diagram_ir", Run: bootstrap.MigrateDiagramIR},
		{ID: "0111_document_source_space_item", Run: bootstrap.MigrateDocumentSourceSpaceItem},
		{ID: "0112_purge_profile_card_documents", Run: bootstrap.PurgeProfileCardDocuments},
		{ID: "0113_profile_card_jobs", Run: bootstrap.MigrateProfileCardJobs},
		{ID: "0114_artifact_readme_to_profile", Run: bootstrap.MigrateArtifactReadmeToProfile},
		{ID: "0115_job_queue_fairness", Run: bootstrap.MigrateJobQueueFairness},
		{ID: "0116_visibility_collapse", Run: bootstrap.MigrateVisibilityCollapse},
		{ID: "0117_space_item_path_index", Run: bootstrap.MigrateSpaceItemPathIndex},
		{ID: "0118_space_ltree_index", Run: bootstrap.MigrateSpaceLtreeIndex},
		{ID: "0119_space_blob_state_partial_index", Run: bootstrap.MigrateSpaceBlobStatePartialIndex},
		{ID: "0120_space_artifact_flatten", Run: bootstrap.MigrateSpaceArtifactFlatten},
		{ID: "0121_drop_legacy_template_tables", Run: bootstrap.DropLegacyTemplateTables},
		{ID: "0122_asset_core", Run: assetcore.Run},
		{ID: "0123_diagram_embedding_vector_dim", Run: func(db *gorm.DB) error {
			return ensureVectorDim(db, "diagram_embeddings", "vector", opts.DiagramEmbeddingDimensions)
		}},
		{ID: "0124_memory_vector_dim", Run: func(db *gorm.DB) error {
			return ensureVectorDim(db, "memories", "embedding", memorycore.EmbeddingDimensions)
		}},
		{ID: "0125_memory_postgres_indexes", Run: memorycore.EnsurePostgresIndexes},
		{ID: "0126_memory_platform_owner", Run: func(db *gorm.DB) error {
			_, err := assetcore.PlatformOwnerID(db)
			if err != nil {
				return fmt.Errorf("load platform owner for memory migration: %w", err)
			}
			return nil
		}},
		{ID: "0127_cleanup_legacy_global_memory_owner", Run: bootstrap.CleanupLegacyGlobalMemoryOwner},
		{ID: "0128_import_legacy_global_memory", Run: func(db *gorm.DB) error {
			platformOwnerID, err := assetcore.PlatformOwnerID(db)
			if err != nil {
				return fmt.Errorf("load platform owner for legacy memory import: %w", err)
			}
			result, err := memorycore.NewStore(db, nil).ImportLegacyGlobal(context.Background(), opts.LegacyMemoryBasePath, platformOwnerID)
			if err != nil {
				return fmt.Errorf("legacy memory import failed (files=%d imported=%d existing=%d): %w",
					result.Files, result.Imported, result.Existing, err)
			}
			if result.Files > 0 {
				slog.Info("Legacy memory import completed",
					"files", result.Files, "imported", result.Imported, "existing", result.Existing)
			}
			return nil
		}},
		{ID: "0129_project_latest_run_id_column", Run: execSQL("ALTER TABLE projects ADD COLUMN IF NOT EXISTS latest_successful_run_id uuid")},
		{ID: "0130_project_latest_completed_at_column", Run: execSQL("ALTER TABLE projects ADD COLUMN IF NOT EXISTS latest_successful_completed_at timestamptz")},
		{ID: "0131_auth_sessions", Run: runAuthSessionMigrate},

		// task 202607120521 安全止血：
		//   R2 —— users.is_system + **轮换**已部署环境里访客 Cody 的硬编码口令哈希。
		//         仅从源码删掉密码常量是不够的：库里那行 bcrypt hash 仍然对应着那个
		//         已经泄露给所有读过源码的人的明文口令。
		//   R9 —— users.is_admin（授权路由门发现的提权洞：6 条平台全局配置写入端点
		//         此前任何注册用户都能打，其中 config/generation 写的是含 LLM API key
		//         与 endpoint 的全局 runtime_configs）。
		{ID: "0132_account_security", Run: bootstrap.MigrateAccountSecurity},

		// 按 ADMIN_EMAILS 幂等对账 is_admin（双向：授予 + 收回）。
		// 每次启动都跑，不只是首次迁移——名单变了要能立刻生效。
		{ID: "0133_grant_platform_admins", Run: func(db *gorm.DB) error {
			return bootstrap.GrantPlatformAdmins(db, opts.AdminEmails)
		}},
		{ID: "0134_paradigm_bilink_tables", Run: runParadigmBilinkMigrate},
		{ID: "0135_paradigm_extraction_jobs", Run: runParadigmExtractionJobsMigrate},
		// task 202607160307：旧图范式收编阶段 B——物理删除空表与绑定列（阶段 A 已删代码与路由）。
		{ID: "0136_drop_diagram_paradigm", Run: bootstrap.DropDiagramParadigmTables},
		// task 202607160953：写作范式收编阶段 A·汲取迁移——两份平台章法转统一范式 + distiller skill 退役。
		{ID: "0137_migrate_writing_paradigms", Run: bootstrap.MigrateWritingParadigms},
		// task 202607160953 阶段 B：物理删除旧写作范式空表与四个绑定列（阶段 A 部署验证绿后执行）。
		{ID: "0138_drop_writing_paradigm", Run: bootstrap.DropWritingParadigmTables},
	}
}

func execSQL(sql string) func(db *gorm.DB) error {
	return func(db *gorm.DB) error {
		return db.Exec(sql).Error
	}
}

func runAutoMigrate(db *gorm.DB) error {
	return db.AutoMigrate(autoMigrateModels()...)
}

func autoMigrateModels() []interface{} {
	return []interface{}{
		&models.User{},
		&models.UserSession{},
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
		// task 202607142230-paradigm-bilink-redesign S1：统一范式身份、版本与资产双链。
		&models.Paradigm{},
		&models.ParadigmVersion{},
		&models.ParadigmAssetLink{},
		&models.ParadigmExtractionJob{},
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
	}
}

func runAuthSessionMigrate(db *gorm.DB) error {
	return db.AutoMigrate(&models.UserSession{})
}

// runParadigmBilinkMigrate 为已经记账 0100 的存量库幂等补建 S1 三表。
// 全新库仍由 0100 的同一组模型创建，两条路径共用 GORM schema。
func runParadigmBilinkMigrate(db *gorm.DB) error {
	return db.AutoMigrate(
		&models.Paradigm{},
		&models.ParadigmVersion{},
		&models.ParadigmAssetLink{},
	)
}

// runParadigmExtractionJobsMigrate 为已经记账 0100 的存量库幂等补建 S2a 任务表及局部唯一索引。
// 全新库先由 0100 建表，再由本步补齐 PostgreSQL partial unique index。
func runParadigmExtractionJobsMigrate(db *gorm.DB) error {
	if err := db.AutoMigrate(&models.ParadigmExtractionJob{}); err != nil {
		return err
	}
	return bootstrap.MigrateParadigmExtractionJobs(db)
}

// ensureVectorDim aligns a pgvector column's declared dimension with want.
// pgvector stores the declared dim in pg_attribute.atttypmod directly (no
// header offset); typmod = -1 means "no dim declared".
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
				"refusing to ALTER to avoid data loss - drop or dump the table manually, then restart",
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
