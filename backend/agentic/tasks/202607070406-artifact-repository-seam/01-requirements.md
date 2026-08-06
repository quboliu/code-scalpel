# 01 需求分析

## 文档信息

- Task ID: 202607070406-artifact-repository-seam
- 需求标题: artifact 包引入 Repository seam
- 日期: 2026-07-07
- 负责人: Codex
- 关联需求/工单: 用户直接指派

## 1. 需求背景

### 1.1 业务背景

artifact API 负责产物列表、详情、血缘、反馈、术语册、产物状态与手动重跑等读写路径。项目中已有 job、label、project、generation、codeannotation、studio、workspace 等领域完成同类 repository seam，artifact 需要按相同模式收口数据库访问。

### 1.2 触发原因

当前 `pkg/api/artifact.Service` 直接持有 `*gorm.DB`，业务逻辑和 GORM 查询耦合。`pkg/api/artifact/repository.go` 已提供最终版 `Repository` 接口，需要补齐 GORM 实现并将 Service 改为依赖接口。

### 1.3 当前痛点

- Service 内散落多处 `s.db` 查询，测试替身和后续迁移成本高。
- artifact 领域尚未与已完成 seam 的兄弟领域保持一致。
- 数据访问细节与业务规则混在同一层，维护时容易扩大改动范围。

## 2. 目标与非目标

### 2.1 目标

- 新增 `pkg/api/artifact/repository_gorm.go`，完整实现既有 `Repository` 接口。
- 将 `Service` 的数据库依赖从 `*gorm.DB` 替换为 `Repository`。
- 将 `service.go`、`rerun.go`、`status.go` 中的 raw GORM 查询迁移到 Repository 实现。
- 更新 router 和 artifact 测试中的 `NewService` 构造参数。
- 保持接口响应、业务分支、错误映射、排序和权限逻辑不变。

### 2.2 非目标

- 不修改 handler、DTO、object reader、generation revision creator 或 internal models。
- 不修改已存在的 `ArtifactObjectReader`、`TrackRerunner`、`RevisionRunCreator`、`GraphLayoutStatusProvider` 接口。
- 不引入新业务行为、新查询过滤条件或数据库结构变更。
- 不创建分支、不提交、不推送。

## 3. 用户故事

1. 作为后端维护者，我希望 artifact API 通过 Repository 访问持久层，以便业务逻辑可以脱离 GORM 细节演进。
2. 作为测试编写者，我希望 Service 依赖接口而不是裸 `*gorm.DB`，以便后续能更容易替换持久层。
3. 作为 API 使用者，我希望本次重构不改变任何 artifact 行为，以便现有前端和集成调用不受影响。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 明确的 refactor 规格、禁止触碰文件清单、验证命令清单。
- 系统输入: 既有 `Repository` 接口、Service 内现有 GORM 查询、兄弟领域 seam 参考实现。
- 依赖输入: GORM、uuid、internal models。

### 4.2 输出

- 页面/接口输出: 不应变化。
- 数据输出: 不应变化。
- 日志/指标输出: 不应变化。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/artifact`
- `pkg/api/router.go`

### 5.2 涉及接口

- Go 构造函数 `artifact.NewService` 的首参从 `*gorm.DB` 改为 `Repository`。
- HTTP API 无变更。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无 schema 变更；仅移动查询位置。

### 5.5 涉及部署/运维

- 无部署脚本或生产配置变更。

## 6. 约束条件

- 技术约束: 必须完全按 `pkg/api/artifact/repository.go` 的接口签名实现。
- 时间约束: 当前任务内完成最小闭环。
- 兼容性约束: 不改 HTTP handler 和 DTO；不改不相关包接口。
- 安全/权限约束: `findProjectForRead` / `findProjectForWrite` 的授权判断留在 Service。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Preload 链迁移错误 | 详情、血缘或报告响应缺失关联数据 | 中 | 按 repository doc comments 和原查询逐项核对 |
| ctx 传递改变行为 | 非 ctx 方法出现非预期取消或 tracing 行为 | 低 | 无 ctx 的既有方法显式传 `context.Background()` |
| nil repo 测试行为改变 | 仅代理类测试可能 panic 形态改变 | 中 | `NewService(nil, ...)` 保持 nil，不包装 `NewGormRepository(nil)` |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Repository 实现完整 | `gormRepository` 实现 `Repository` 全部方法，编译通过 | 1,2 |
| AC-2 | Service 不再持有裸 DB | artifact service/rerun/status 中无 `s.db` 调用 | 1 |
| AC-3 | 构造调用更新 | router 和测试中传入 `Repository`，nil 测试保持 nil | 2 |
| AC-4 | 验证通过 | 用户指定四条 `go vet` / `go test` / `go build` 命令全部通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需额外用户确认；按既有接口契约执行。
- 是否存在阻塞: 暂无。
