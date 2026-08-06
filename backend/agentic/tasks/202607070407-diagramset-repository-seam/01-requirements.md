# 需求分析

## 背景

`diagramset` 服务层目前直接持有 `*gorm.DB` 并在业务逻辑中拼接查询。仓库已存在经过审阅的 `pkg/api/diagramset/repository.go` 接口契约，需要按既有 seam 系列方式把持久化调用收口到 Repository。

## 目标

- 新增 `diagramset` 的 GORM-backed Repository 实现。
- 将 `Service` 从持有 `*gorm.DB` 改为持有 `Repository`。
- 保持所有现有 Service 方法签名与行为不变。
- 按现有 query shape 机械搬迁数据库调用，不改变过滤、预载、排序、事务与错误触发条件。

## 非目标

- 不修改 handler、DTO、thumbnail store、models。
- 不改造 `ThumbnailObjectStore`。
- 不新增业务能力，不调整鉴权策略，不改变 API 行为。
- 不创建分支、不提交、不推送。

## 用户故事

作为后续架构维护者，我希望 `diagramset.Service` 不直接依赖 GORM，这样可以沿用其他业务域的 repository seam，降低测试替身与持久化实现替换成本。

## 输入输出

- 输入：既有 `Repository` 接口契约、当前 `service.go` / `versions_service.go` / `publish_service.go` 中的 GORM query。
- 输出：新增 `repository_gorm.go`，服务层改为调用 `Repository`，router 与测试构造改为注入 `NewGormRepository(db)`。

## 影响范围

- `pkg/api/diagramset/`
- `pkg/api/router.go` 的 diagramset service wiring 单行
- 任务文档 `agentic/tasks/202607070407-diagramset-repository-seam/`

## 约束与风险

- 必须精确实现 `repository.go` 中的接口，不能增删改签名。
- Service 方法不能新增 `context.Context` 参数，Repository 调用统一传 `context.Background()`。
- 事务路径必须通过 `WithinTx` 传入 tx-bound Repository。
- 风险主要在 query 搬迁时遗漏 `Preload`、`Scopes`、`Where`、`RowsAffected` 或 sentinel error 映射。

## 验收标准

- `s.db` 不再出现在 `pkg/api/diagramset` 服务实现中。
- `NewService` 接收 `Repository`，router 与测试改为注入 `NewGormRepository(db)`。
- 指定四条验证命令通过：
  - `go vet ./pkg/api/diagramset/...`
  - `go test -count=1 ./pkg/api/diagramset/...`
  - `go build ./cmd/server`
  - `go build ./...`
