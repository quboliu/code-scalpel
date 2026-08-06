# 02 现状分析

## 文档信息

- Task ID: 202607070406-diagramset-repository-seam
- 需求标题: diagramset 引入 Repository seam
- 日期: 2026-07-07
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/router.go` 中通过 `diagramset.NewService(r.db)` 构造服务。
- 关键服务: `pkg/api/diagramset/service.go`、`versions_service.go`、`publish_service.go`。
- 关键页面: 无前端改动。
- 配置位置: 无。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/diagramset/repository.go` | 已完成的 Repository 合约 | 否 |
| `pkg/api/diagramset/repository_gorm.go` | 待新增的 GORM Repository 实现 | 是 |
| `pkg/api/diagramset/service.go` | CRUD、fork、search 与 helper | 是 |
| `pkg/api/diagramset/versions_service.go` | version list/get/create | 是 |
| `pkg/api/diagramset/publish_service.go` | publish/unpublish 与发布快照补齐 | 是 |
| `pkg/api/router.go` | production wiring | 是，仅 diagramset 构造行 |
| `pkg/api/diagramset/service_test.go` | service 测试构造 | 是，仅 `NewService` call site |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
HTTP handler / test
  -> diagramset.Service
  -> Service 内部直接使用 s.db / tx 拼 GORM 查询
  -> PostgreSQL / SQLite test DB
```

### 2.2 关键调用说明

- `List` 根据 public/mine/default scope 拼查询，计算 count 后分页并加载 tags。
- `Get`、`ThumbnailRef`、`Fork` 分别使用 visible/public/thumbnail scoped 查询。
- `CreateVersion`、`Publish`、`Unpublish` 使用 GORM transaction 与 `SELECT FOR UPDATE`。
- `Search` 的向量路径直接读 `diagram_embeddings` 并 join `diagram_sets` 套 visible scope。
- `applyPublishedSnapshotsForViewer` 批量读取 published version 快照并覆盖非 owner 可见内容。

## 3. 当前实现机制

### 3.1 功能行为

- diagramset 支持 owner 私有草稿、public 公开资产、builtin 只读资产。
- 非 owner 读取已发布资产时读取 published version 快照，owner 读取最新草稿并计算 `HasUnpublishedChanges`。
- 版本创建与发布流程通过事务和行锁保护。

### 3.2 关键逻辑

- 授权和 builtin read-only 判断由 Service 内 `authz.Can`、`CanEditDiagram`、`getMutableDiagramSet` 等逻辑处理。
- SQL scope 由 `assets.Scope` / `ScopeFor` 生成。
- fork 重复保护由 `assets.ExistingActiveForkID` 完成。
- thumbnail object 删除已由独立 `ThumbnailObjectStore` seam 处理。

### 3.3 已有保护/约束

- `ErrNotFound` 屏蔽不可见或无权限资源。
- `ErrBuiltinReadOnly` 阻止 builtin 更新、删除、创建版本、发布、取消发布。
- `ErrVersionConflict` 阻止 stale publish。
- `ErrForkAlreadyExists` 阻止同一用户重复 fork 活跃源。

## 4. 已知问题

- `Service` 与 GORM 耦合，和其它已 seamed 域不一致。
- transaction callback 当前暴露 `*gorm.DB`，后续难以用 Repository 替代或 mock。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- diagramset service 与 repository。
- assets scope/forkguard。
- router wiring。

### 5.2 相关接口

- 内部 Go 构造接口 `NewService`。
- 无 HTTP API 变更。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `diagram_sets`
- `diagram_set_versions`
- `diagram_tags`
- `diagram_embeddings`

## 6. 上下游影响

### 6.1 上游依赖

- router 构造需要提供 `diagramset.Repository`。
- tests 需要通过 `NewGormRepository(db)` 构造 service。

### 6.2 下游影响

- handler、DTO、models、thumbnail store 不应感知变化。
- 数据库查询结果应保持不变。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，Service 仍持有 `*gorm.DB`。
- 主要缺口: 缺少 `gormRepository` 实现，Service 未改用 `Repository`。
- 后续设计重点: 机械搬迁查询链，保留 Service 业务分支和所有外部行为。
