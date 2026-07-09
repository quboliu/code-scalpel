# 01 需求分析

## 文档信息

- Task ID: 202607070406-diagramset-repository-seam
- 需求标题: diagramset 引入 Repository seam
- 日期: 2026-07-07
- 负责人: Codex
- 关联需求/工单: 用户直接指派

## 1. 需求背景

### 1.1 业务背景

`pkg/api/diagramset` 负责图表资产的列表、读取、创建、更新、删除、fork、版本、发布与搜索。仓库中 job、label、project、generation、codeannotation、studio、workspace 等域已按相同模式把 Service 与 GORM 访问隔离，本次需要把 diagramset 补齐到同一架构风格。

### 1.2 触发原因

`pkg/api/diagramset/repository.go` 已存在并定义完成的 `Repository` 合约，但 `Service` 仍直接持有 `*gorm.DB` 并在业务方法中拼接查询。需要机械迁移到 Repository seam，行为不变。

### 1.3 当前痛点

- Service 同时承载业务规则与 GORM 查询细节，测试与替换持久化实现不够清晰。
- 事务内逻辑直接依赖 `*gorm.DB`，不符合已 seamed 域的边界。
- router 与测试仍以裸 DB 构造 diagramset service。

## 2. 目标与非目标

### 2.1 目标

- 新增 GORM 版 `Repository` 实现，严格实现既有 `Repository` 合约。
- 将 `Service` 的持久化依赖从 `*gorm.DB` 改为 `Repository`。
- 保留现有 service 方法签名与行为，包括错误触发条件、查询范围、预加载、排序、分页与事务语义。
- 更新 router 与 diagramset 测试中的构造方式。
- 执行指定 vet/test/build 验证。

### 2.2 非目标

- 不改 `handler.go`、`dto.go`、`versions_dto.go`、`versions_handler.go`、`thumbnail_store.go`、`internal/models`。
- 不改 `ThumbnailObjectStore`、队列、embedder、索引器协议。
- 不新增业务能力、不改 API 请求/响应、不改数据库 schema。
- 不创建分支、不提交、不推送。

## 3. 用户故事（User Stories）

1. 作为后端维护者，我希望 diagramset 与其它已 seamed 域一样通过 Repository 访问数据库，以便 Service 保持业务逻辑边界清晰。
2. 作为 API 调用方，我希望 diagramset 行为在重构后完全不变，以便现有页面、测试与客户端不需要适配。
3. 作为测试维护者，我希望 service 可通过 Repository 构造，以便后续更容易替换持久化实现或注入测试替身。
4. 作为发布维护者，我希望事务内的版本与发布流程仍保持原子性，以便并发保存、发布、取消发布不会出现回归。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 明确的 refactor 规格、禁止修改范围、验证命令。
- 系统输入: 现有 `Repository` interface、diagramset service 查询链、已 seamed generation 风格参考。
- 依赖输入: GORM、`assets.Scope`、`assets.ExistingActiveForkID`、现有 models。

### 4.2 输出

- 页面/接口输出: 无变化。
- 数据输出: 无 schema 或数据迁移变化。
- 日志/指标输出: 无预期变化。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/diagramset`
- `pkg/api/router.go`

### 5.2 涉及接口

- Go 内部构造接口 `diagramset.NewService` 从 `*gorm.DB` 改为 `Repository`。
- HTTP API 不变。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 只移动 GORM 查询位置，不改表结构、字段或数据写入语义。

### 5.5 涉及部署/运维

- 无部署脚本或生产配置变更。

## 6. 约束条件

- 技术约束: 必须严格实现现有 `Repository` interface，不改方法名、签名或注释合约。
- 时间约束: 本轮内完成机械迁移与指定验证。
- 兼容性约束: 不改 service 对外方法签名，不改 handler。
- 安全/权限约束: `assets.Scope`、owner/public/builtin/read-only 检查必须保持原触发条件。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 查询链迁移时漏掉 `Preload` / `Scopes` / 条件 | 可见性或返回内容回归 | 中 | 按原文件逐段搬迁，并跑 diagramset 测试 |
| 事务 Repository 绑定错误 | 发布或版本写入失去原子性 | 中 | `WithinTx` 按指定形状实现，事务内只调用 tx Repository |
| `context.Background()` 使用不一致 | 行为与 GORM 默认 context 偏离 | 低 | Service 内所有 repo 调用显式传 `context.Background()` |
| router/test 构造遗漏 | 编译失败 | 中 | `rg` 搜索 `NewService(db)` 与 `diagramset.NewService(r.db)` |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Repository 实现完整 | `gormRepository` 实现 `repository.go` 所有方法，未改 interface | US-1 |
| AC-2 | Service 不再持有裸 DB | `Service` 字段为 `repo Repository`，业务方法无 `s.db` 查询 | US-1, US-3 |
| AC-3 | 行为保持 | diagramset 单测通过，错误分支与查询范围不变 | US-2, US-4 |
| AC-4 | 构造入口更新 | router 与 diagramset 测试均通过 `NewGormRepository(db)` 构造 | US-3 |
| AC-5 | 指定验证通过 | `go vet`、diagramset 测试、server build、全量 build 均通过 | US-2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无；若 `Repository` interface 与现有行为不匹配则停止，但当前阅读未发现缺口。
- 是否存在阻塞: 无。
