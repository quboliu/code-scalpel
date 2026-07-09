# 现状分析

## 当前实现位置

- `pkg/api/space/service.go`（1736 行）：`Service{db *gorm.DB, blobs *blobStoreContext, cache *cache.Client, docPromoter DocCollectionPromoter}`。29 处 db 调用中的大部分在此文件：`PromoteFile`、`WriteBackDocumentMarkdown`、`ListTree`/`fetchTreeRows`、`CreateItem`、`PublishGeneratedMarkdown`、`UploadFile`、`GetContent`、`UpdateContent`、`DeleteItem`、`RenameItem`、`ListRevisions`、`GetProfileStatus`/`GetProfileCard`/`latestProfileArtifact`、`authorizeProject`、`createRevision(Data)`、`findItemByPath`、`ensureParentDirs`、`findParentID`、`ListMyFiles`。
- `pkg/api/space/blob_store.go`：`blobStoreContext{s3 *s3client.Client}`，`findOrCreateBlob(ctx, tx *gorm.DB, data, mimeType)` 做 CAS 去重/落库/MinIO 上传三阶段；不持有 db，但接收调用方传入的 `tx`。
- `pkg/api/space/ltree.go`：`updateItemLtree(ctx, tx *gorm.DB, item)`、`rewriteSubtreeLtree(ctx, tx *gorm.DB, projectID, oldLtree, newLtree)`（原生 ltree SQL）。
- `pkg/api/space/collab.go`：独立的 `CollabService{db *gorm.DB, cfg config.CollabConfig}`，`FetchSnapshot` / `StoreSnapshot` 直接查/写 `project_space_collab_docs` + `project_space_revisions` + `project_space_items`。
- `pkg/api/space/upload_presigned.go`：`InitUpload` / `CompleteUpload` 走两段式预签名上传，直接操作 `project_space_blobs` / `project_space_items` / `project_space_revisions`。
- `pkg/api/space/subtree_lock.go`：`validateNoCycle` 纯函数，无 DB，不受影响。

## 关键调用链

- 写路径统一走 `s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {...})`（9 处：`WriteBackDocumentMarkdown`、`CreateItem`、`PublishGeneratedMarkdown`、`UploadFile`、`UpdateContent`、`DeleteItem`、`RenameItem`、`CompleteUpload`、`StoreSnapshot`），事务内部反复调用同一批内部 helper（`ensureParentDirs`、`findParentID`、`createRevision(Data)`、`findSubtreeItemsByPath`、`findItemForPath`、`cascadeSoftDeleteRevisions`、`updateItemLtree`、`rewriteSubtreeLtree`），这些 helper 原本都直接接收 `tx *gorm.DB` 并自行拼 GORM 查询。
- 行级锁与软删除：`DeleteItem` / `RenameItem` 的核心查询都带 `clause.Locking{Strength:"UPDATE"}` + `deleted_at IS NULL`；多数"按路径查单个 item"的查询（`PublishGeneratedMarkdown`/`UploadFile`/`UpdateContent`/`ensureParentDirs`/`findParentID`）反而**没有** `deleted_at` 过滤，这是既有行为，不是 bug，必须原样保留。
- CAS blob 路由：`createRevisionData` 调用 `blobStoreContext.findOrCreateBlob`，内部先查 sha256 去重（`FindCommittedBlobBySHA256`），未命中则建 blob 行 + 可选 MinIO 上传 + 二阶段提交。`upload_presigned.go` 的 `InitUpload`/`CompleteUpload` 复用同一去重/提交模式，但分别写在 Service 里（未经过 `blobStoreContext`）。

## 已知问题

- 无功能性 bug；现状是"能跑但未收口"，与其余 9 个已收口域（job/label/project/generation/workspace/studio/diagramset/artifact/observability/doccollection）风格不一致。
- 测试基建：`pkg/api/space` 使用 `go-sqlmock`（回归测试断言具体 SQL 文本片段，如 `SELECT * FROM "project_space_items".*FOR UPDATE`），而不是 diagramset/diagramparadigm 用的 sqlite 内存库——这意味着 Repository 化后生成的 SQL 必须逐字保持不变，否则会直接炸现有回归测试（尤其是 codex blocker #3/#5 的回归用例）。

## 影响上下游

- `pkg/api/router.go`：`spaceapi.NewService(r.db, r.s3Client, r.cacheClient)`、`spaceapi.NewCollabService(r.db, r.cfg.Collab)`。
- `cmd/worker/main.go`：`spaceapi.NewService(db, s3, nil)`（artifact 生成 markdown 发布路径）。
- `internal/bootstrap/migrate_space_artifact_flatten.go`：`spaceapi.NewService(db, nil, nil)`（一次性迁移脚本）。
- `pkg/api/doccreation/space_publish_adapter.go`：只持有 `*spaceapi.Service` 并调用其公开方法（`PublishGeneratedMarkdown` 等），不构造实例，签名不变故不受影响——但该包当前正被另一个并行任务重构，处于独立的编译失败状态，与本任务无关。
