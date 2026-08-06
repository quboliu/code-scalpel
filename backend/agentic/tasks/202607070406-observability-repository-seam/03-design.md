# 方案设计

## 候选方案

### 方案一：Service 继续持有 `*gorm.DB`，只新增 helper

优点是改动少。缺点是不能达成 repository seam 目标，数据库依赖仍暴露在 Service。

### 方案二：严格实现既有 `Repository` 接口

新增 `gormRepository`，把每段数据库查询按原形搬入 repository 方法；Service 改为调用接口，保留业务聚合与非数据库探针逻辑。

## 最终方案

采用方案二。`repository.go` 已是设计契约，本次不修改接口与命名 row 类型。

## 实施切片

1. 新建 `repository_gorm.go`，实现所有 repository 方法。
2. 改造 `Service` 字段和 `NewService` 签名。
3. 删除 `profileCardBaseQuery`，其四个调用点分别改为 repository 方法。
4. 将 agent、job、generation、artifact、postgres ping 的数据库访问切到 repository。
5. 将 `Timeseries` 四段查询切到 repository，保留 bucket 逻辑。
6. 更新 router 与 observability 测试构造。
7. 执行指定四条验证命令。

## 变更点

- `Service` 从 `db *gorm.DB` 变为 `repo Repository`。
- `NewService` 首参从 `*gorm.DB` 变为 `Repository`。
- `checkPostgres` 改为根据 `s.repo.Ping(ctx)` 的结果组装 `ServiceStatus`。
- `collectWorkflowPatterns` 改为 `rows, _ := s.repo.AgentStepToolSequences(ctx, userID)`，保持忽略错误。

## 接口与数据结构

不新增公共 HTTP 接口，不修改 DTO 和模型。Go 层构造函数签名变化只影响内部 wiring 与测试。

## 兼容性

查询语句、过滤条件、预加载、排序、聚合、错误返回语义按原实现搬迁。`NewService(nil, ...)` 在健康探针测试中保留，用于不触发 Postgres 检查的场景。

## 回滚方案

如验证失败或发现行为偏差，可回退本任务涉及文件到改造前状态；没有数据库迁移或外部状态变更。

## 验证方案

- `go vet ./pkg/api/observability/...`
- `go test -count=1 ./pkg/api/observability/...`
- `go build ./cmd/server`
- `go build ./...`
