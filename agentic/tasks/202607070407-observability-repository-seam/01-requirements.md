# 01 需求分析

## 文档信息

- Task ID: 202607070407-observability-repository-seam
- 需求标题: Observability 引入 Repository seam
- 日期: 2026-07-07
- 负责人: Codex
- 关联需求/工单: 对话需求

## 1. 需求背景

### 1.1 业务背景

- 代码库正在按领域逐步把 API Service 与底层持久化实现解耦，已完成 job、label、project、generation、codeannotation、studio、workspace 等领域的 repository seam。

### 1.2 触发原因

- `pkg/api/observability` 的 `Service` 仍直接持有 `*gorm.DB`，与已完成领域的结构不一致。

### 1.3 当前痛点

- 观测聚合业务逻辑与 GORM 查询链混在同一层，测试替换持久化实现不够直接。
- 数据库查询散落在 `service.go` 与 `timeseries.go`，后续维护 seam 边界时容易遗漏。

## 2. 目标与非目标

### 2.1 目标

- 按既有 `repository.go` 契约实现 GORM-backed Repository。
- 让 `Service` 持有 `Repository` 而非 `*gorm.DB`。
- 将现有内联 GORM 查询机械迁移到 repository 实现，保持零行为变更。
- 更新 router 和相关测试构造方式。

### 2.2 非目标

- 不修改 `handler.go`、`dto.go` 或 `internal/models`。
- 不修改 `GraphHealthProbe` / `ObjectStorageHealthProbe` 接口。
- 不修正既有查询差异或错误吞掉行为。
- 不提交、不推送、不创建分支。

## 3. 用户故事（User Stories）

1. 作为后端维护者，我希望 observability 的数据库访问通过 Repository seam 收口，以便 Service 层只表达聚合业务规则。
2. 作为测试维护者，我希望 Service 可注入 Repository，以便后续可用替身实现覆盖观测聚合逻辑。
3. 作为现有 API 使用者，我希望本次重构不改变查询结果和健康检查行为，以便前端和运行时无需适配。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 指定 repository seam 重构范围、必须保留的行为差异、验证命令。
- 系统输入: 现有 `repository.go` 接口、`service.go`、`timeseries.go`、测试和 generation 参考实现。
- 依赖输入: GORM、现有 models、assets scope 规则。

### 4.2 输出

- 页面/接口输出: 无变更。
- 数据输出: 无变更。
- 日志/指标输出: 无变更。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/observability`
- `pkg/api/router.go`

### 5.2 涉及接口

- Go 内部构造函数 `observability.NewService` 的首参从 `*gorm.DB` 改为 `Repository`。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无 schema 或数据迁移。

### 5.5 涉及部署/运维

- 无部署脚本变更。

## 6. 约束条件

- 技术约束: 必须严格使用既有 `repository.go` 方法与类型，不增删改签名。
- 时间约束: 本轮完成最小机械迁移与验证。
- 兼容性约束: 保留原查询链、过滤条件、排序、预加载和错误处理行为。
- 安全/权限约束: 保留原 `assets.ScopeFor(...).Visible(userID)` 范围过滤。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 查询迁移时改动 WHERE/JOIN/COALESCE 顺序 | API 统计结果变化 | 中 | 逐项对照原内联查询，保留已知差异 |
| `NewService(nil, ...)` 测试被误包成非 nil repository | 健康探针 nil 测试语义变化 | 低 | literal nil 调用保持不变 |
| `collectWorkflowPatterns` 错误处理被“修正” | 行为变化 | 低 | 按要求丢弃 repository 错误 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Service 不再持有 raw `*gorm.DB` | `Service` 字段为 `Repository`，业务层无 `s.db` 查询 | 1, 2 |
| AC-2 | GORM Repository 完整实现契约 | `repository.go` 所有方法均由 `repository_gorm.go` 实现 | 1 |
| AC-3 | 行为保持 | 指定 vet/test/build 命令通过，查询链按原实现迁移 | 3 |
| AC-4 | 调用点适配 | router 和测试构造方式可编译 | 2, 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
