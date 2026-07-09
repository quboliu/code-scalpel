# 02 现状分析

## 文档信息

- Task ID: 202607070406-artifact-repository-seam
- 需求标题: artifact 包引入 Repository seam
- 日期: 2026-07-07
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/artifact/repository.go`: 已存在且未跟踪，定义最终版 `Repository` 接口。
- `pkg/api/artifact/service.go`: Service 当前持有 `db *gorm.DB`，包含 artifact、feedback、lexicon、report 等查询。
- `pkg/api/artifact/rerun.go`: 手动重跑路径直接查询最新成功分析 job 和已有 artifact run。
- `pkg/api/artifact/status.go`: 产物状态路径直接查询 job、analysis run、artifact runs 和 layout rebuild job 计数。
- `pkg/api/router.go`: router 仍以 `r.db` 构造 artifact service。
- `pkg/api/artifact/service_m2_test.go`: 测试直接调用 `NewService(db, ...)` 或 `NewService(nil, ...)`。

## 2. 关键路径

- artifact list/detail/lineage: 先项目读权限校验，再查询 artifact 或血缘链。
- feedback: 先 artifact 可见性校验，再 list/create feedback。
- lexicon: 项目读权限校验后分页查询术语、facets 和导出文件元数据。
- product status: 项目读权限校验后读取最新代码分析、analysis run、artifact runs 和 layout rebuild 状态。
- rerun: 项目写权限校验后读取最新成功分析版本，并检查同轨道是否已有 pending/running run。

## 3. 调用链

- `pkg/api/router.go` 初始化 `artifact.Service`。
- handler 调用 `Service` 的公开方法。
- Service 内部 helper 负责权限、查询和响应组装。
- 当前所有数据库查询直接通过 `s.db` 或 `s.db.WithContext(ctx)` 完成。

## 4. 已知问题

- Service 与 GORM 强耦合，和已完成 seam 的兄弟领域风格不一致。
- 多个 helper 中重复处理 GORM not-found，但查询本身无法独立替换。
- `NewService(nil, ...)` 被用于只测试 revision creator 的场景，必须保持 nil Repository 语义。

## 5. 影响上下游

- 上游: router 构造参数需要改为 `artifact.NewGormRepository(r.db)`。
- 下游: handler 和 DTO 不应感知变更。
- 测试: 只有 artifact M2 测试中的 `NewService(db, ...)` 需要包一层 GORM repository。

## 6. 查询契约核对

- `FindArtifactWithRelations` / `ListArtifactsByProject`: 使用 3 级 preload，即 `GenerationRun`、`GenerationRun.DiagramSet`、`GenerationRun.DiagramSetVersion`。
- `ListArtifactsByIDsWithRelations`: 使用 4 级 preload，额外包含 `GenerationRun.SourceJob`，供 lineage 路径使用。
- `FindArtifactLineageIDs`: 使用现有 recursive CTE，Repository 内扫描为行结构后返回 `[]uuid.UUID`。
- status 和 rerun helper 查询保持原有 where/order/limit 语义。

## 7. 结论

现状支持机械迁移。主要风险集中在查询链逐项搬迁和构造调用更新，不涉及 schema、HTTP API 或鉴权模型变更。
