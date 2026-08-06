# 方案设计

## 候选方案

### 方案一：按 `Repository` 契约做纯机械迁移

新增 `gormRepository`，把所有内联 GORM 查询逐个移入 repository 方法；Service 改为只调用 repo，保留业务逻辑。

优点：与 generation 等已完成 seam 风格一致，改动边界清楚，便于验证。缺点：需要仔细映射每个查询，避免机械遗漏。

### 方案二：最小包装 raw DB

保留 Service 的 `*gorm.DB`，只新增部分 helper。优点是改动较少；缺点是不能达成本任务目标，也与既有 seam 系列不一致。

## 最终方案

采用方案一。`pkg/api/artifact/repository.go` 是最终接口契约；`repository_gorm.go` 实现每个方法。`Service` 改为：

- 字段：`repo Repository`
- 构造：`NewService(repo Repository, revisionCreator RevisionRunCreator, artifactObjects ArtifactObjectReader) *Service`
- 无 `ctx` 的方法内部对 repo 调用使用 `context.Background()`。
- 有 `ctx` 的方法透传入参 `ctx`。

## 实施切片

1. 新增 `pkg/api/artifact/repository_gorm.go`，实现所有 repository 方法。
2. 改 `service.go`：构造、字段、artifact/list/feedback/report/lexicon/helper 查询迁移。
3. 改 `rerun.go`：latest analysis 与 in-flight 查询迁移。
4. 改 `status.go`：product status 相关查询迁移。
5. 改 `router.go` 与 `service_m2_test.go` 构造参数。
6. 运行格式化与指定验证命令。

## 变更点

- 新增 artifact GORM repository。
- Service 不再直接依赖 GORM 作为持久化字段。
- 不改变 public handler 方法、DTO、models、外部 API。

## 兼容性

- 对外 HTTP API 不变。
- Service 方法签名除 `NewService` 第一参数类型外不变；router 和本包测试同步适配。
- `NewService(nil, ...)` 保持 nil interface 语义，避免改变无 DB 路径测试行为。

## 回滚方案

本任务不提交。若需回滚，可仅撤销本任务改动文件：`pkg/api/artifact/repository_gorm.go`、`service.go`、`rerun.go`、`status.go`、`pkg/api/router.go`、`pkg/api/artifact/service_m2_test.go` 以及本任务文档。

## 验证方案

- `gofmt` 目标 Go 文件。
- `go vet ./pkg/api/artifact/...`
- `go test -count=1 ./pkg/api/artifact/...`
- `go build ./cmd/server`
- `go build ./...`
- 使用 `rg` 确认 artifact service/rerun/status 不再有 `s.db`。
