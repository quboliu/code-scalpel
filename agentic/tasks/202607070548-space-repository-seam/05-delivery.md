# 交付总结

本任务已为 `pkg/api/space`（Project Space / 文件树，全仓最复杂域之一）引入 Repository seam：新增 `repository.go`（37 方法接口）+ `repository_gorm.go`（GORM 实现），覆盖 Item / Revision / Blob（CAS）/ ltree / Project / ArtifactRun / 跨项目聚合（ListMyFiles）/ CollabDoc 全部 29 处 db 调用与 9 处事务。`Service`、独立的 `CollabService`（Hocuspocus 协作）以及内部结构体 `blobStoreContext`（CAS blob 路由）三方统一改为依赖同一个 `Repository` 接口；`ltree.go`/`blob_store.go`/`collab.go`/`upload_presigned.go`/`service.go` 中原先接收 `tx *gorm.DB` 的内部 helper（`ensureParentDirs`、`findParentID`、`findItemForPath`、`findSubtreeItemsByPath`、`cascadeSoftDeleteRevisions`、`createRevision(Data)`、`updateItemLtree`、`findOrCreateBlob` 等）统一改为接收 `Repository`。软删除语义（多处路径查询历史上不过滤 `deleted_at`）、行级锁（`clause.Locking{Strength:"UPDATE"}`）、LIKE 子树前缀转义、CAS 去重两阶段提交等既有行为原样保留，未做任何"顺手修正"。

`NewService`/`NewCollabService` 改为接收 `Repository`；`pkg/api/router.go`（两处）、`cmd/worker/main.go`、`internal/bootstrap/migrate_space_artifact_flatten.go` 四处外部构造调用同步改为注入 `spaceapi.NewGormRepository(db)`。未修改 handler、DTO、models、`DocCollectionPromoter` 接口。

验证：`go vet ./pkg/api/space/...` 零报错，`go test ./pkg/api/space/...` 全绿（含依赖具体 SQL 文本的 sqlmock 回归用例），`go build ./cmd/worker/... ./internal/bootstrap/...` 通过。`go build ./cmd/server` 复验后通过（exit 0）——验证过程中一度受一个**并行、非本任务**的 `pkg/api/doccreation` repository-seam 任务中间态阻塞（`git status` 确认与本任务改动零交集），该任务收敛后复验已转绿。整仓 `go vet`（排除 doccreation 自身仍在收尾的测试文件）零报错；`go test` 除 `pkg/api/files`/`pkg/artifact`/`pkg/hooks` 三处与本任务无关的既有 schema 失败外全绿。硬性约束四条（零行为变更 / 不改 handler·models·已有接口 / go vet 零报错 / 测试通过 + server build 成功）均已闭环。

本任务未执行 git commit / push（由调用方决定是否连同 diagramparadigm 一并提交）。
