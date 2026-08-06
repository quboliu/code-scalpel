# 03 方案设计

## 文档信息

- Task ID: 202607070406-artifact-repository-seam
- 需求标题: artifact 包引入 Repository seam
- 日期: 2026-07-07
- 负责人: Codex

## 1. 设计目标

- 让 artifact Service 依赖 `Repository` 接口，而不是直接依赖 `*gorm.DB`。
- 将数据库查询机械搬迁到 GORM Repository 实现。
- 保持业务行为、错误语义、排序语义和 ctx 行为不变。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 按既有 `Repository` 接口新增 GORM 实现，并替换 Service 查询调用 | 与兄弟领域 seam 一致，改动边界清晰 | 需要逐项核对查询链 | 是 |
| B | 保留 Service 的 DB 字段，仅新增部分 helper | 改动更小 | 未达成 seam 目标，仍耦合 GORM | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `gormRepository` 和 `NewGormRepository`。
- 每个 Repository 方法使用 `r.db.WithContext(ctx)` 执行原查询。
- Service 结构体字段改为 `repo Repository`。
- 无 ctx 的 Service 方法在调用 Repository 时使用 `context.Background()`。
- 有 ctx 的 Service 方法直接透传现有 ctx。
- router 和测试更新为传入 Repository。

### 3.2 选择理由

- 完全符合用户指定目标和既有 repository seam 风格。
- 对外 HTTP API 与模型保持不变。
- 查询集中在 repository 实现中，Service 保留业务规则。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 artifact GORM Repository | AFK | — | 1,2 | `go vet ./pkg/api/artifact/...` |
| S-2 | Service/rerun/status 改用 Repository | AFK | S-1 | 1,3 | `go test -count=1 ./pkg/api/artifact/...` |
| S-3 | router 和测试构造调用更新 | AFK | S-2 | 2,3 | `go build ./cmd/server`、`go build ./...` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | artifact Service 依赖反转 | `*gorm.DB` 改为 `Repository` |
| 代码（模块/接口级） | 新增 GORM Repository | 实现所有持久层查询 |
| 接口 | `NewService` Go 构造函数 | 首参类型改为 `Repository` |
| 配置 | 无 | 不改配置 |
| 部署 | 无 | 不改部署脚本 |
| 文档 | 任务闭环文档 | 按仓库流程记录 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无 HTTP 路径变化。
- 请求: 无 HTTP 请求变化。
- 响应: 无 HTTP 响应变化。
- 兼容性: 仅 Go 内部构造函数首参类型变化，调用点同步更新。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: HTTP 行为保持兼容。
- 前端兼容: 无影响。
- 数据兼容: 无 schema 和数据迁移。
- 部署兼容: 构建产物接口内部变更，部署方式不变。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 查询搬迁遗漏 | 编译失败或运行时缺数据 | `rg "s\\.db"` 兜底检查 | artifact 包测试 |
| not-found 语义改变 | 错误映射不一致 | Repository 透传 GORM error，Service 保持 errors.Is 判断 | API 错误码测试 |
| `nil` 构造语义改变 | nil-db 单测路径改变 | nil 调用保持 `NewService(nil, ...)` | artifact 单测 |

## 9. 回滚方案

### 9.1 回滚条件

- artifact 包测试或全仓 build 失败且无法在当前任务内修复。
- 核心查询契约发现与既有接口设计不可调和。

### 9.2 回滚步骤

1. 在工作树中撤销本任务新增的 `repository_gorm.go` 和 Service 构造改动。
2. 恢复 router/test 调用为旧 `*gorm.DB` 形态。
3. 保留交付文档说明未闭环原因。

### 9.3 回滚影响

- 回滚后 artifact Service 继续直接依赖 GORM；无数据影响。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server`
- `go build ./...`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/artifact/...`

### 10.3 冒烟验证

- 本次为内部 seam，无需启动服务；以包测试和全仓构建作为最小闭环。

### 10.4 监控观察点

- 无生产发布动作；若后续发布，观察 artifact list/detail/status/rerun endpoint 错误率。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限用户指定文件和新增 repository 实现、任务文档。
- 需补充事项: 无。
