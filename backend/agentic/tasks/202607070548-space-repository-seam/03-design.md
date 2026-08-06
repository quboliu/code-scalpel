# 方案设计

## 候选方案

### 方案 A：机械 Repository seam（沿用 diagramset/doccollection 风格）

新增 `Repository` 接口 + `gormRepository` 实现，把 Service / CollabService / blobStoreContext 现有的 inline GORM query 原样搬入 Repository 方法，业务分支保留在原处；内部 helper（`ensureParentDirs` 等）从接收 `tx *gorm.DB` 改为接收 `Repository`。

优点：变更面可控、与已完成的 9 个域风格一致、最贴近零行为变化。

### 方案 B：先拆 CollabService/blobStoreContext 再收口

先把 `blobStoreContext` 和 `CollabService` 重构成独立子域（各自 Repository），再合并到 Service 的 Repository。

缺点：引入新的包结构决策，扩大变更面，且 `blobStoreContext` 与 `Service` 共享同一批表（`project_space_blobs`/`items`/`revisions`），拆分收益低、风险高，超出本任务"零行为变更"范围。

## 最终方案

采用方案 A，三方（Service / CollabService / blobStoreContext）共用同一个 `pkg/api/space.Repository` 接口类型。

## 接口设计要点

- `Repository` 方法按"查询 shape"而非"调用点"归并：例如 `FindItemByProjectPath`（project_id+path，无 deleted_at 过滤）被 `PublishGeneratedMarkdown`/`UploadFile`/`UpdateContent`/`ensureParentDirs`/`findParentID`/`RenameItem` 收尾复用；`LockLiveItemByProjectPath`（+deleted_at IS NULL +FOR UPDATE）被 `DeleteItem`/`RenameItem`/`findItemForPath` 复用。
- 新增方法覆盖：Item（12 个查询变体 + Create/Update×2/DeleteSubtree/CountByPath/ListSubtreeForUpdate/ListVisibleItemsForTree）、Revision（Find×3/List/MaxVersionNo/Create/SoftDeleteByItemIDs）、Blob（Find×2/Create/UpdateFields/IncrementRefCount）、ltree（RewriteSubtreeLtree，原生 SQL 原样迁入）、Project（FindByID）、ArtifactRun（FindLatestProfileRun）、跨项目聚合（ListMyFiles，含原生 JOIN + Scan）、CollabDoc（Find/Save/UpdateSnapshotRevision）。
- `WithinTx(ctx, func(tx Repository) error) error` 与其余域一致。
- ctx 传递：Space 全域已有 `.WithContext(ctx)`，因此所有 Repository 方法调用直接传入真实 `ctx`（区别于 diagramparadigm 域退化为 `context.Background()`）。

## 实施切片

1. 新增 `pkg/api/space/repository.go`：接口 + `MyFilesFilter`/`MyFilesRow` 辅助类型。
2. 新增 `pkg/api/space/repository_gorm.go`：`gormRepository` 完整实现，`likeSubtreePrefix` 从 `service.go` 搬入（纯函数，逻辑不变）。
3. 改 `ltree.go`：`updateItemLtree` 改接收 `Repository`，内部查询改为 `tx.FindItemPathLtreeByID` + `tx.UpdateItemByID`；`rewriteSubtreeLtree` 整体下沉为 `Repository.RewriteSubtreeLtree`（原包级函数移除，调用点改为 `tx.RewriteSubtreeLtree(...)`）。
4. 改 `blob_store.go`：`blobStoreContext.findOrCreateBlob` 参数 `tx *gorm.DB` → `repo Repository`，内部四处 db 调用改走 Repository 方法；`loadBlobBytes` 不涉及 DB，不变。
5. 改 `collab.go`：`CollabService.db` → `repo Repository`；`FetchSnapshot`/`StoreSnapshot` 改走 Repository（`StoreSnapshot` 的内部事务改用 `s.repo.WithinTx(ctx, ...)`）。
6. 改 `upload_presigned.go`：`InitUpload`/`CompleteUpload` 全部 db 调用改走 `s.repo` / tx-bound `Repository`。
7. 改 `service.go`：`Service.db` → `Service.repo`；`NewService` 签名改为接收 `Repository`；9 处事务改用 `s.repo.WithinTx`；`ensureParentDirs`/`findParentID`/`findItemForPath`/`findSubtreeItemsByPath`/`cascadeSoftDeleteRevisions`/`createRevision(Data)` 等 helper 签名从 `tx *gorm.DB` 改为 `tx Repository`；移除包级 `likeSubtreePrefix`（已迁入 repository_gorm.go）。
8. 改 wiring：`pkg/api/router.go`（Service + CollabService 两处）、`cmd/worker/main.go`、`internal/bootstrap/migrate_space_artifact_flatten.go` 改为注入 `spaceapi.NewGormRepository(db)`；`pkg/api/drawchat/paradigm_inject_test.go`（diagramparadigm 域联动，见对应任务）。
9. 改测试构造：`service_test.go`（sqlmock 版 `newMockedService`）、`service_my_files_test.go`/`service_promote_test.go`/`service_writeback_test.go`（`&Service{db: db}` 字面量）统一改为注入 `NewGormRepository(db)`。

## 接口与数据结构变更

- `space.NewService` 参数类型从 `*gorm.DB` 变为 `Repository`；`space.NewCollabService` 同理。
- `blobStoreContext.findOrCreateBlob` 的第二个参数类型从 `*gorm.DB` 变为 `Repository`（包内私有方法，非导出 API，不影响外部调用方）。
- 不修改 handler、DTO、models、`DocCollectionPromoter` 接口。

## 兼容性

Service / CollabService 对外公开方法签名不变，`pkg/api/doccreation/space_publish_adapter.go`、`pkg/api/drawchat` 等下游只依赖具体类型的公开方法，无需改动（drawchat 的测试文件因直接调用 `diagramparadigm.NewService` 需要同步调整，属于 diagramparadigm 任务的联动收尾）。唯一需要改的构造点集中在 router / cmd/worker / internal/bootstrap / 本包测试。

## 回滚方案

若验证失败且短期内无法收敛，可回退：删除 `repository.go`/`repository_gorm.go`，恢复 `service.go`/`blob_store.go`/`ltree.go`/`collab.go`/`upload_presigned.go` 的 `*gorm.DB` 直连版本，四处 wiring 恢复 `NewService(db, ...)`/`NewCollabService(db, ...)`。

## 验证方案

- `go vet ./pkg/api/space/...`
- `go test -count=1 ./pkg/api/space/...`（sqlmock 回归用例对 SQL 文本敏感，是本次搬迁"零行为变更"的主要证据来源）
- `go build ./...`、`go build ./cmd/server`（当前受并行 doccreation 任务阻塞，见 04）
