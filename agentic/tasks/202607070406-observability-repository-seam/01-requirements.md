# 需求分析

## 背景

本次任务延续既有 repository seam 系列改造，将 `pkg/api/observability` 从直接持有 `*gorm.DB` 调整为依赖包内 `Repository` 接口。`repository.go` 已由前序工作提供最终接口和命名行类型，本次只实现该接口并迁移调用点。

## 目标

- 新增 `pkg/api/observability/repository_gorm.go`，提供 `NewGormRepository(db *gorm.DB) Repository` 与完整 GORM 实现。
- 将 `Service` 的数据库依赖从 `db *gorm.DB` 替换为 `repo Repository`。
- 将 `service.go` 与 `timeseries.go` 中的 GORM 查询搬到 repository 实现，业务聚合逻辑保持在 Service。
- 更新 `pkg/api/router.go` 的 observability service 构造，传入 `observability.NewGormRepository(r.db)`。
- 更新 observability 测试中的构造方式，保留显式 `NewService(nil, ...)` 的 nil 语义。

## 非目标

- 不修改 `handler.go`、`dto.go` 或 `internal/models`。
- 不修改 `GraphHealthProbe` / `ObjectStorageHealthProbe` 接口与注入逻辑。
- 不修复既有查询不一致或错误处理松散行为。
- 不创建分支、不提交、不推送。

## 用户故事

作为后续维护者，我希望 observability 的数据库访问被 Repository 接口隔离，这样 Service 层可以只表达观测聚合规则，数据库查询细节集中在 GORM 实现中。

## 输入输出

- 输入：既有 `pkg/api/observability/repository.go` 接口、现有 Service 内联查询、既有测试。
- 输出：工作区代码改动与任务文档；验证命令的实际结果。

## 影响范围

- `pkg/api/observability/service.go`
- `pkg/api/observability/timeseries.go`
- `pkg/api/observability/repository_gorm.go`
- `pkg/api/observability/service_health_test.go`
- `pkg/api/observability/timeseries_test.go`
- `pkg/api/router.go`

## 约束

- repository 接口和命名类型不可增删改名或改签名。
- 迁移必须零行为变更，包括 stale profile-card 查询的两个不同 `COALESCE` 列表、workflow pattern 查询错误继续被忽略、agent brief 三个查询链保持分离。
- 不引入 `context.Background()`；沿用调用方传入的 `ctx`。

## 风险

- GORM 链条搬迁时若遗漏 `Join`、`Scope`、`Preload`、`Order`、`Select` 或错误处理行为，会造成仪表盘数据可见性或统计结果变化。
- `Service` 结构字段改名会影响测试中直接构造 `Service` 的场景。

## 验收标准

- `go vet ./pkg/api/observability/...` 通过。
- `go test -count=1 ./pkg/api/observability/...` 通过。
- `go build ./cmd/server` 通过。
- `go build ./...` 通过。
- 不产生提交，不触碰 git 配置或破坏性命令。
