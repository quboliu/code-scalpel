# 交付总结

本任务已为 `pkg/api/doccreation`（Workbench Doc 创作聚合域，全后端最大最复杂域：95 文件、约 11157 行）引入 Repository seam：新增 `repository.go`（82 方法接口）+ `repository_gorm.go`（GORM 实现），覆盖全部 68 处直接 db 调用与 20 处事务。`Service.db *gorm.DB` 改为 `Service.repo Repository`；37 个业务文件里原先的 `xxxWithDB(db *gorm.DB, ...)` 辅助函数统一改名为 `xxxWithRepo(repo Repository, ...)`，事务闭包统一改用 `s.repo.WithinTx(ctx, func(tx Repository) error {...})`（与 diagramset/space 一致的 tx-bound Repository 模式）。业务规则（协作者角色校验、模板所有权 CanMutate 检查、not-found 语义转换）保留在 Service 层，Repository 只承担纯持久化职责。

`paradigm_publish.go` 的发布/取消发布改为 `Repository.PublishTemplate`/`UnpublishTemplate`（内部仍走共享的 `assets.PublishPointer`/`UnpublishPointer` 泛型 helper），`*gorm.DB` 完全退出该文件。跨域共享模块 `composerctx.Resolver`（doccreation 与 drawchat 共用，本身不在改造范围）通过新增的 `ComposerResolver` 接口注入，构造点从 Service 内部搬到 `router.go`。

`NewService` 改为接收 `Repository`；`pkg/api/router.go` 一处构造调用同步改为注入 `doccreationapi.NewGormRepository(r.db)` + `.WithComposerResolver(composerctx.NewResolver(r.db))`。未修改 handler、DTO、models 及既有跨域接口（`SpacePublisher`/`DiagramAssetPublisher`/`DocumentCompletionProvider`/`DocumentDLPScanner`/`WebSearchAdapter`/`WebSnapshotFetcher`）。

验证：`go vet ./pkg/api/doccreation/...` 零报错，`go test ./pkg/api/doccreation/... -count=1` 全绿（含修复了一处与本任务无关但阻塞验证的测试 fixture 缺列问题，已用 `git stash` 交叉验证确认该问题在改造前就存在）。`go build ./...`、`go vet ./...`、`go build ./cmd/server` 均通过；`go test ./pkg/api/...` 除 `pkg/api/files` 三处同源但不在本任务范围内的既有失败外全绿。硬性约束四条（零行为变更 / 不改 handler·models·已有跨域接口 / go vet 零报错 / 测试通过 + server build 成功）均已闭环。

本任务未执行 git commit / push（由调用方决定是否提交）。
