# 需求分析

## 背景

`space`（Project Space / 文件树）服务层目前直接持有 `*gorm.DB`，且数据库调用分散在 `service.go`、`blob_store.go`、`ltree.go`、`collab.go`、`upload_presigned.go` 五个文件（29 处 db 调用，9 处事务）。这是继 doccollection/diagramset/artifact/observability 四域之后，repository seam 系列剩余域中最复杂的一个：除 Service 自身外，还有独立的 `CollabService`（Hocuspocus 协作）与内部结构体 `blobStoreContext`（CAS blob 路由）共享同一套持久化访问。

## 目标

- 新增 `space` 的 GORM-backed Repository 实现，覆盖 Service / CollabService / blobStoreContext 三处 db 访问。
- `Service.db`、`CollabService.db` 从 `*gorm.DB` 改为 `Repository`；`blobStoreContext.findOrCreateBlob` 从接收 `tx *gorm.DB` 改为接收 `Repository`。
- 保持所有现有 Service / CollabService 公开方法签名与行为不变。
- 按现有 query shape 机械搬迁数据库调用，不改变过滤、软删除语义、行锁、事务边界与错误触发条件。

## 非目标

- 不修改 handler、DTO、models、`DocCollectionPromoter` 接口。
- 不新增业务能力，不调整鉴权策略，不改变 API 行为。
- 不触碰 S3 / Redis 客户端逻辑本身（仅调整它们与 DB 调用的搭接方式）。
- 不创建分支、不预先决定是否 commit（由验证结果决定）。

## 用户故事

作为后续架构维护者，我希望 `space.Service` 及其协作服务不直接依赖 GORM，这样可以沿用其他业务域已验证的 repository seam 模式，降低测试替身与持久化实现替换成本；尤其是 Space 域的软删除、行级锁、ltree 物化路径、CAS blob 去重等复杂事务逻辑，收口后更易审计。

## 输入输出

- 输入：`pkg/api/space/service.go` / `blob_store.go` / `ltree.go` / `collab.go` / `upload_presigned.go` / `subtree_lock.go` 现状实现；已验证的 diagramset/doccollection Repository seam 模式。
- 输出：新增 `pkg/api/space/repository.go`（接口）+ `repository_gorm.go`（实现），五个业务文件改为调用 `Repository`，router / cmd/worker / internal/bootstrap 三处外部构造调用改为注入 `NewGormRepository(db)`。

## 影响范围

- `pkg/api/space/`（全部非测试 .go 文件 + 相关 _test.go 构造点）
- `pkg/api/router.go` 的 space service / collab service wiring
- `cmd/worker/main.go`、`internal/bootstrap/migrate_space_artifact_flatten.go` 的 `spaceapi.NewService` 调用点
- `pkg/api/doccreation/space_publish_adapter.go`、`pkg/api/drawchat`：仅依赖 `*space.Service` 具体类型的公开方法，签名不变，预期零改动（doccreation 当前因另一并行任务处于未编译状态，与本任务无关）

## 约束与风险

- 必须精确实现新设计的 `Repository` 接口，不能在实施过程中随意增删签名。
- Space 所有既有调用都已显式 `.WithContext(ctx)`，因此 Repository 方法调用一律传入真实 `ctx`（不同于 diagramparadigm 域可退化为 `context.Background()`）。
- 事务路径（9 处）必须通过 `WithinTx` 传入 tx-bound Repository；`blobStoreContext.findOrCreateBlob`、`ltree.go` 的两个包级函数、`createRevision(Data)`、`ensureParentDirs`、`findParentID`、`findItemForPath`、`findSubtreeItemsByPath`、`cascadeSoftDeleteRevisions` 等内部 helper 原本直接接收 `tx *gorm.DB`，需统一改为接收 `Repository`。
- 风险点：
  - 软删除语义不一致：多处路径查询（`FindItemByProjectPath` 等）历史上并未过滤 `deleted_at`，必须原样保留，不能顺手"修正"。
  - 行锁（`clause.Locking{Strength:"UPDATE"}`）与 LIKE 子树前缀转义必须精确保留。
  - `CollabService` 与 `Service` 共用同一个 `Repository` 类型但分属两个结构体，避免二次定义。
  - `ListMyFiles` 的原生 JOIN + Scan 查询需要整体搬迁，字段名/别名不可变。
- 已知阻塞：`pkg/api/doccreation` 当前被另一个并行 seam 任务修改中，处于编译失败的中间态；这会导致 `go build ./cmd/server` 与 `go build ./...` 暂时失败，但该失败与本任务无关（git status 显示本任务未触碰 doccreation 任一文件）。

## 验收标准

- `s.db` / `tx *gorm.DB`（业务 helper 签名）不再出现在 `pkg/api/space` 服务实现中（`repository_gorm.go` 内部实现除外）。
- `NewService` / `NewCollabService` 接收 `Repository`，router / cmd/worker / internal/bootstrap 与本包测试构造改为注入 `NewGormRepository(db)`。
- 指定验证命令通过：
  - `go vet ./pkg/api/space/...`
  - `go test -count=1 ./pkg/api/space/...`
  - `go build ./...`（排除已知的、非本任务引入的 doccreation 并行改动阻塞）
  - `go build ./cmd/server`（同上，待 doccreation 并行任务收敛后复验）
