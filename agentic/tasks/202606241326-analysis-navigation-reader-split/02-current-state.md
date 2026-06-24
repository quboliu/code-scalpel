# 02 现状分析

## 文档信息

- Task ID: 202606241326-analysis-navigation-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 导航端点
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/graph/analysis_handler.go`
- `pkg/api/graph/service.go`
- `pkg/graph/query/analysis.go`
- `pkg/graph/query/navigation.go`
- `pkg/graph/query/neo4jstore/analysis_adapter.go`
- `pkg/graph/query/memstore/analysis_fake.go`

## 2. 关键路径

1. Graph service `WithReadModel` 注入 `analysisReader`。
2. `analysis_handler.go` 的 `resolveProject` 返回 `query.AnalysisReader`。
3. `ListPackages`、`ListPackageContents`、`GetEntityDetail`、`GetFileDeclarations` 通过 `AnalysisReader` 调用。
4. `AnalysisAdapter` 再委托 Neo4j client 的同名方法。
5. 同名能力已存在于 `query.NavigationReader` 与 `neo4jstore.NavigationAdapter`。

## 3. 调用链与依赖关系

- `/graph/analysis/*` HTTP handler 当前把多类查询都绑定到一个 `AnalysisReader`。
- Agent graph tools 已经通过 `NavigationReader` 使用同一组导航能力。
- `readmodel.Model` 已暴露 `NavigationReader()`，但 Graph HTTP service 的 `ReadModel` Interface 还没有包含它。

## 4. 已知问题

- `AnalysisReader` 中导航方法已经与 `NavigationReader` 重复。
- `AnalysisFake` 仍为导航 endpoints 提供 fake，导致 legacy fake 过宽。
- 直接删除方法会破坏 HTTP handler；必须先迁 handler。

## 5. 上下游影响

- 上游: Graph HTTP handler、Graph service readmodel 注入、route tests。
- 下游: `NavigationReader` production/fake Adapter。
- 外部接口: `/graph/analysis/packages`、`/contents`、`/entity`、`/file` 路由行为必须保持兼容。

## 6. 约束与机会

- `query.PackageSummary`、`query.EntitySummary`、`query.EntityDetail` 与 legacy Neo4j DTO JSON tag 等价。
- `memstore.NavigationFake` 已有脚本化函数与调用记录，适合替换 route test 中的 `AnalysisFake`。
- 本切片完成后 `AnalysisReader` 可删除四个重复方法，Interface 明显变窄。

## 7. 现状结论

可以实施。迁移四个导航 endpoints 是安全的最小切片；依赖、调用、实体关系、质量、snapshot endpoints 继续留在 `AnalysisReader`，后续逐组迁移。
