# 需求分析

## 背景

`doccreation`（Workbench Doc 创作聚合域）是全后端最大最复杂的域：95 个文件、约 11157 行、68 处直接 `.db.`/`s.db` 调用、20 处 `s.db.Transaction`。这是继 job/label/project/generation/workspace/studio/diagramset/artifact/observability/doccollection/diagramparadigm/space 之后 repository seam 系列的又一个域（且是体量最大的一个）。

与其它域不同，doccreation 大量使用"`xxxWithDB(db *gorm.DB, ...)`"这一层：同一段业务逻辑（如 `findOwnedDocumentWithDB`、`findCurrentRevisionWithDB`、`createCurrentRevisionWithDB`、`findOwnedPlanWithDB` 等）既被 Service 顶层方法用 `s.db` 直接调用，又被多个事务闭包用 `tx` 调用，形成一张跨 20+ 个文件的调用网。

## 目标

- 新增 `doccreation` 的 GORM-backed Repository 实现，覆盖 Service 全部 68 处直接 db 调用 + 20 处事务。
- `Service.db *gorm.DB` 改为 `Service.repo Repository`；所有 `xxxWithDB(db *gorm.DB, ...)` 辅助函数统一改为 `xxxWithRepo(repo Repository, ...)`。
- 保持 Service 全部导出方法签名与行为不变（零功能损失）。
- 不改 handler 层，不改已有跨域接口（`SpacePublisher`/`DiagramAssetPublisher`/`DocumentCompletionProvider`/`DocumentDLPScanner`/`WebSearchAdapter`/`WebSnapshotFetcher`）。

## 非目标

- 不修改 handler、DTO、models。
- 不新增业务能力，不调整鉴权策略，不改变 API 行为。
- 不重构 `pkg/composerctx`（共享的 @-引用/斜杠命令解析模块）；doccreation 侧只把它从"直接持有 `*gorm.DB`"改为通过新增的 `ComposerResolver` 接口注入，构造仍在 router 完成。

## 用户故事

作为后续架构维护者，我希望 doccreation（体量最大、事务最密集的域）也收口到与其余 11 个域一致的 Repository seam，这样后续排查草稿/版本/提案/范式蒸馏相关问题时，能像其它域一样对持久化层做隔离测试，而不必每次都拉起真实数据库。

## 输入输出

- 输入：`pkg/api/doccreation/` 现状实现（22 个文件直接 `.db.`；另有 15 个文件声明 `xxxWithDB(db *gorm.DB, ...)` 辅助函数但自身不直接 `.db.`）；已验证的 diagramset/doccollection/space Repository seam 模式（尤其是 `WithinTx(ctx, func(tx Repository) error) error` 事务seam）。
- 输出：新增 `pkg/api/doccreation/repository.go`（接口，82 个方法）+ `repository_gorm.go`（GORM 实现），37 个业务文件改为调用 `Repository`，`pkg/api/router.go` 一处外部构造调用改为注入 `NewGormRepository(db)`。

## 影响范围

- `pkg/api/doccreation/`：全部非测试 `.go` 文件（除 DTO / handler / 跨域 adapter）+ 相关 `_test.go` 构造点（约 20 个测试文件的 `NewService(db)` 调用点）。
- `pkg/api/router.go` 的 `docCreationService` wiring。
- `pkg/api/doccreation/references.go`：新增 `ComposerResolver` 接口 + `Service.WithComposerResolver`，替换原先 `composerctx.NewResolver(s.db)` 的直接构造。

## 约束与风险

- 必须精确落地设计出的 `Repository` 接口，不能在实施过程中随意增删签名。
- doccreation 全域从未调用 `.WithContext(ctx)`（grep 验证），因此 Repository 方法调用一律传入 `context.Background()`——即使调用方法本身带 `ctx` 参数，也不得顺手把 `ctx` 灌进去，否则会引入"请求取消/超时开始影响 DB 事务"这一未曾存在过的新行为。
- 20 处事务里嵌套了大量 `xxxWithDB` 互相调用（如 `generatePlanWithDB` → `preparePlanProposalDraftWithDB` → `materializePlanTargetDocumentWithDB` → `createDocumentInTx` → `createCurrentRevisionWithDB`），必须整条链路统一改造，不能只改叶子结点。
- `documents.go`/`plans.go`/`proposal_revision_write.go` 等文件里，事务闭包内 `tx.Model(doc).Updates(map)` 之后没有显式 reload 时，依赖了 GORM 对 `.Model(structPtr).Updates(map)` 会把 map 里能匹配上 schema 字段的值写回该 struct 的副作用（已用 gorm 源码 `callbacks/update.go` 的 `ConvertToAssignments`/`assignValue` 验证）；改造后这一隐式副作用会丢失，逐一核对后确认所有受影响调用点都有显式 reload 或字段值本就与写入前一致，不影响可观察行为。
- `composerctx.NewResolver` 直接依赖 `*gorm.DB`，是 doccreation/drawchat 共享的跨域模块，不在本任务改造范围内；doccreation 侧新增 `ComposerResolver` 接口做适配，构造点搬到 router。
- 已知阻塞（预期）：本任务实施期间 `pkg/api/doccreation` 自身处于编辑中间态，`go build ./cmd/server` 在实施完成前会失败；这是本任务自身的过程状态，非其它并行任务引入。

## 验收标准

- `s.db` 不再出现在 `pkg/api/doccreation` 任一业务文件中（`repository_gorm.go` 内部实现除外）。
- `NewService` 接收 `Repository`；router 与本包测试构造改为注入 `NewGormRepository(db)`。
- 指定验证命令通过：
  - `go vet ./pkg/api/doccreation/...`
  - `go test -count=1 ./pkg/api/doccreation/...`
  - `go build ./...`
  - `go build ./cmd/server`
