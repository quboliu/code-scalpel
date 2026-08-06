# 03 方案设计

## 文档信息

- Task ID: 202607070407-observability-repository-seam
- 需求标题: Observability 引入 Repository seam
- 日期: 2026-07-07
- 负责人: Codex

## 1. 设计目标

- 以 `repository.go` 为唯一契约，新增 GORM-backed 实现。
- Service 仅依赖 `Repository`，保留聚合、映射、排序、截断等业务逻辑。
- 查询链逐条迁移，保留原 JOIN、Scope、Select、Where、Group、Order、Preload、Count、Scan、Find 行为。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 机械迁移所有 GORM 查询到 `gormRepository`，Service 调 Repository | 行为最容易对照，符合既有 seam 风格 | repository 方法较多 | 是 |
| B | 同时重构查询复用和错误处理 | 代码可能更简洁 | 会改变既有行为，超出范围 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `gormRepository`，构造函数 `NewGormRepository(db *gorm.DB) Repository`。
- `Service` 字段从 `db *gorm.DB` 改为 `repo Repository`，`NewService` 首参同步改为 `Repository`。
- `checkPostgres` 改为调用 `s.repo.Ping(ctx)`，返回原有 `ServiceStatus`。
- `timeseries.go` 仅替换四条查询，桶聚合逻辑不变。
- router 仅在 observability service 构造处包一层 `NewGormRepository`。

### 3.2 选择理由

- 与 generation 等已完成领域的 seam 风格一致。
- 最小化业务层改动，降低零行为迁移风险。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 observability GORM Repository | AFK | — | 1 | `go vet ./pkg/api/observability/...` |
| S-2 | Service 和 timeseries 改用 Repository | AFK | S-1 | 1, 2, 3 | `go test -count=1 ./pkg/api/observability/...` |
| S-3 | router 和测试构造适配 | AFK | S-2 | 2, 3 | `go build ./cmd/server`、`go build ./...` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | observability repository seam | Service 与 GORM 解耦 |
| 接口 | `NewService` 首参类型 | 内部 Go 构造接口变化，不影响 HTTP |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不改部署脚本 |
| 文档 | 任务文档 | 记录分析、设计、验证与交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: Go 内部 `observability.NewService`。
- 请求: 不涉及 HTTP 请求变更。
- 响应: 不涉及 HTTP 响应变更。
- 兼容性: 调用点同步更新。

### 6.2 数据结构变更

- 无数据库结构变更。
- 使用既有 `repository.go` 命名 row 类型替代 Service 内匿名 scan target。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: HTTP 行为保持。
- 前端兼容: 无影响。
- 数据兼容: 无 schema 变更。
- 部署兼容: 无部署步骤变化。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 查询链迁移不完整 | 编译失败或统计异常 | `rg s.db`、vet/test/build | observability API 错误率 |
| 错误处理行为变化 | 前端可见结果变化 | 对照特殊说明保留吞错和忽略 Count 错误行为 | observability summary/agent 响应 |

## 9. 回滚方案

### 9.1 回滚条件

- 编译或观测包测试无法通过。
- 运行时 observability 查询出现明显行为回归。

### 9.2 回滚步骤

1. 恢复本任务修改的 observability、router 和测试文件。
2. 移除新增 `repository_gorm.go`。
3. 重新运行验证命令。

### 9.3 回滚影响

- 回滚后 Service 重新直接依赖 `*gorm.DB`，不涉及数据变更。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server`
- `go build ./...`

### 10.2 测试验证

- `go vet ./pkg/api/observability/...`
- `go test -count=1 ./pkg/api/observability/...`

### 10.3 冒烟验证

- 本次为内部 seam 重构，无前端或真实服务冒烟；以编译、vet 和包级测试覆盖最小闭环。

### 10.4 监控观察点

- 后续上线关注 observability API 500、数据库查询错误、dashboard 统计是否异常。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限用户指定文件范围和任务文档。
- 需补充事项: 无。
