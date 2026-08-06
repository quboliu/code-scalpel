# 需求分析：迁移 SnapshotReader DTO ownership

## 背景

前序切片已经把 analysis snapshot 查询从旧 `AnalysisReader` 拆到 `SnapshotReader`。但 `SnapshotReader` 的 Interface 仍直接返回 `pkg/graph/neo4j` 下的 `Snapshot` / `SnapshotDiff` DTO，导致 Graph HTTP 测试和 memstore fake 继续依赖 storage DTO。这个 seam 已经存在两个 adapter（Neo4j adapter 与 memstore fake），下一步应该把它的测试表面和调用方表面收口到 `pkg/graph/query`。

## 目标

- 在 `pkg/graph/query` 中定义 snapshot seam 自有 DTO。
- `query.SnapshotReader` 改为返回 query DTO。
- `neo4jstore.SnapshotAdapter` 负责从 Neo4j DTO 映射到 query DTO。
- `memstore.SnapshotFake` 和 Graph API snapshot 测试不再 import `pkg/graph/neo4j`。
- 保持 `/graph/analysis/snapshots` 与 `/graph/analysis/snapshots/diff` 的 JSON 响应字段不变。

## 非目标

- 不修改 Neo4j `Snapshot` / `SnapshotDiff` 数据结构。
- 不改 `ListSnapshots` / `GetSnapshotDiff` 的 Cypher 和排序逻辑。
- 不改 HTTP 路由、查询参数或状态码。
- 不处理 Catalog、GraphBrowse、MapGeo 等其他 readmodel DTO。
- 不处理 Dependabot 安全告警。

## 用户故事

- 作为 Graph readmodel 维护者，我希望 snapshot seam 的 Interface 只暴露 query 层概念，而不是 storage implementation DTO，以便后续替换存储 adapter 时不用修改 handler 和测试。
- 作为测试维护者，我希望 `memstore.SnapshotFake` 使用 query DTO，让 route tests 验证的是 seam contract，而不是 Neo4j 包的内部类型。

## 输入输出

- 输入：当前 `query.SnapshotReader`、`neo4jstore.SnapshotAdapter`、`memstore.SnapshotFake`、analysis snapshot route tests。
- 输出：query-owned snapshot DTO、adapter 映射函数、更新后的 fake 和测试。

## 影响范围

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/api/graph`
- 本任务目录文档

## 约束

- 遵守 AGENTS.md 的分析、设计、实施、验证流程。
- JSON tag 必须保持兼容。
- 不扩大到其他 readmodel seam。
- 手工编辑使用 `apply_patch`。
- commit message 的 `task:` 字段必须与本任务目录一致。

## 风险

- DTO 字段遗漏会造成 HTTP JSON 响应变化。
- adapter 映射若没有保留 diff entry 切片，会导致 snapshot diff 结果丢失。
- API 测试若仍使用 Neo4j DTO，会掩盖 seam ownership 没迁干净的问题。

## 验收标准

- `pkg/graph/query/snapshot.go` 不再 import `pkg/graph/neo4j`。
- `pkg/graph/query/memstore/snapshot_fake.go` 与 `snapshot_fake_test.go` 不再 import `pkg/graph/neo4j`。
- `pkg/api/graph/analysis_readmodel_test.go` 的 snapshot 测试使用 query DTO。
- 静态搜索确认 snapshot seam 相关 Neo4j DTO 只留在 `neo4jstore` adapter 或 `pkg/graph/neo4j` 自身。
- 相关测试、构建和 diff 检查通过。
