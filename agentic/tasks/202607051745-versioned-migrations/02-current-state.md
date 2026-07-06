# 02 现状分析

- **task-id**：202607051745-versioned-migrations

## 迁移执行序列（`cmd/server/main.go`，实测）

**BEFORE AutoMigrate 组（约 7 步，手写注释保序）**：
1. `DROP INDEX idx_document_collections_slug`（裸 Exec，:71）
2. `CREATE EXTENSION vector`（:79）
3. `bootstrap.EnsureLtreeExtension`（:86）
4. `bootstrap.RenameBlobETagColumn`（:97）
5. `bootstrap.MigrateTemplateColumnsToDiagramSet`（:104）
6. `bootstrap.RenameTemplateCategoriesTable`（:111）
7. `bootstrap.MigrateCardDeckToSkill`（:119）
8. `bootstrap.MigrateLexiconEntryKind`（:126）

**AutoMigrate（:132-220）**：本切片用 `rg -o '&models\\.[A-Za-z0-9_]+\\{\\}'` 实测当前清单为 70 个模型一次性注册；用户口径中的 75 个为旧统计或误计，本任务按 `cmd/server/main.go` 当前 HEAD 原样搬迁。

**AFTER AutoMigrate 组（约 20 步）**：BackfillAdvisorToUnified / BackfillCodyConversationTitles / DropAdvisorMessagesTable / DropAdvisorConversationsTable / MigrateDocumentPublishedRevision / MigrateStudioLabels / MigrateDiagramFork / MigrateDiagramParadigmBinding / MigrateDiagramParadigmReference / MigrateDiagramIR / MigrateDocumentSourceSpaceItem / PurgeProfileCardDocuments / MigrateProfileCardJobs / MigrateArtifactReadmeToProfile / MigrateJobQueueFairness / MigrateVisibilityCollapse / MigrateSpaceItemPathIndex / MigrateSpaceLtreeIndex / MigrateSpaceBlobStatePartialIndex / MigrateSpaceArtifactFlatten …

**seed 前的后置收敛**：当前 `main.go` 在 seed 前还执行 DropLegacyTemplateTables / assetcore.Run / diagram_embeddings 与 memories 的 pgvector 维度校准 / memory Postgres 索引 / 平台 owner 校验 / legacy global memory owner 清理 / legacy memory import。这些不是 seed，本切片一并纳入 registry，避免 main 继续残留迁移编排。

**Seeds（迁移之后，独立关注点）**：SeedSkills / SeedEngineSkills / SeedDocTemplates / SeedAssets / SeedDemoCodeset——幂等数据播种，每次启动跑，**不是 schema 迁移**，本任务不纳入 ledger（保持每启动幂等即可）。

## 关键事实

- 每个 bootstrap 函数**已是幂等 Go**（内部 `IF NOT EXISTS` / 存在性判断 / no-op-when-absent）——纳入 ledger「跑过即跳」是净增强，非风险引入；
- 顺序 = 手写注释里的 `MUST run BEFORE/AFTER AutoMigrate`——本任务把它固化成注册列表位置；
- 无 `schema_migrations` 表，无「本 DB 到了哪一版」记录；
- `scripts/migrations/*.sql`（16 组）= **死代码**（无执行者，仅 Dockerfile optional COPY）；
- worker 侧走 `neo4jClient.AutoMigrate`（Neo4j 约束/索引），是另一存储的独立编排，**本任务只管 Postgres 侧**。

## 冲击面

- `internal/bootstrap/` 函数签名统一为 `func(db *gorm.DB) error`（少数返回值不同需核）——适合统一注册；
- 既有 bootstrap 单测（migrate_*_test.go、seed_*_test.go）不依赖执行顺序，纳入 runner 后仍绿；
- `cmd/server/main.go` 从内联迁移收敛为一次 runner 调用；seed 仍保留在 runner 之后。
