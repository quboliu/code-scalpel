# 方案设计

## 候选方案

### 方案 A：机械 Repository seam

新增 `gormRepository` 完整实现既有接口，将现有 inline GORM query 原样搬入 Repository，Service 只调用方法并保持业务分支。

优点：变更面小，符合既有 seam 系列风格，最接近零行为变化目标。

### 方案 B：顺手重构 Service ctx 与查询组合

为 Service 方法增加 ctx，或抽取更多 query builder/helper。

缺点：会改变公开/内部方法签名并波及 handler，超出本任务范围，行为风险更高。

## 最终方案

采用方案 A。

## 实施切片

1. 新增 `pkg/api/diagramset/repository_gorm.go`：
   - `gormRepository` 持有 `*gorm.DB`。
   - `NewGormRepository(db *gorm.DB) Repository` 返回 GORM 实现。
   - `WithinTx` 使用 `r.db.WithContext(ctx).Transaction` 并把 tx-bound `*gorm.DB` 包成新的 `gormRepository`。
   - 逐一实现 `Repository` 方法，query shape 直接来自当前服务层。
2. 改 `Service`：
   - `db *gorm.DB` -> `repo Repository`。
   - `NewService(db *gorm.DB)` -> `NewService(repo Repository)`。
   - 所有 `s.db` query 改为对应 `s.repo` 方法，业务规则留在 Service。
3. 改事务路径：
   - `CreateVersion` / `Publish` / `Unpublish` 使用 `s.repo.WithinTx`。
   - `ensureCurrentDiagramSourceVersion` 接收 `Repository`。
4. 改 wiring：
   - router 单行注入 `diagramset.NewGormRepository(r.db)`。
   - 测试内 `NewService(db)` 改 `NewService(NewGormRepository(db))`。

## 接口与数据结构变更

- `diagramset.NewService` 参数类型从 `*gorm.DB` 变为 `Repository`。
- 不修改已有 `Repository` 接口。
- 不修改 models、DTO、handler。

## 兼容性

运行时行为应保持一致。唯一构造调用点在 router 与本包测试中同步调整。Service 方法签名不变，handler 无需修改。

## 回滚方案

若验证失败且无法快速定位，可回退本任务改动：删除新增 `repository_gorm.go`，恢复 `Service` 持有 `*gorm.DB` 与原 inline GORM query，router/test 构造恢复 `NewService(db)`。

## 验证方案

- `gofmt` 格式化改动文件。
- `rg "s\\.db|NewService\\(db\\)" pkg/api/diagramset pkg/api/router.go` 核查残留。
- 运行指定验证：
  - `go vet ./pkg/api/diagramset/...`
  - `go test -count=1 ./pkg/api/diagramset/...`
  - `go build ./cmd/server`
  - `go build ./...`
