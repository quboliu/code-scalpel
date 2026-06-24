# 02 现状分析

## 文档信息

- Task ID: 202606241333-analysis-dependency-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 依赖端点
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/graph/analysis_handler.go`
- `pkg/api/graph/service.go`
- `pkg/graph/query/analysis.go`
- `pkg/graph/query/dependency.go`
- `pkg/graph/query/neo4jstore/dependency_adapter.go`
- `pkg/graph/query/memstore/dependency_fake.go`
- `pkg/graph/query/neo4jstore/analysis_adapter.go`
- `pkg/graph/query/memstore/analysis_fake.go`

## 2. 关键路径

1. Graph service `WithReadModel` 注入 `analysisReader`，但尚未注入 `dependencyReader`。
2. `analysis_handler.go` 的 `GetPackageImports`、`GetTransitiveDeps`、`DetectCircularDeps`、`GetCouplingReport` 通过 `resolveProject` 获取 `AnalysisReader`。
3. `AnalysisAdapter` 再委托 Neo4j client 的依赖方法。
4. `DependencyReader` 已覆盖 transitive deps、circular deps、coupling，但缺 package imports。

## 3. 调用链与依赖关系

- Agent graph tools 已经通过 `DependencyReader` 使用依赖能力。
- Graph HTTP analysis handler 仍通过 `AnalysisReader` 使用同一组能力。
- `GetPackageImports` 当前只存在于 `AnalysisReader`，需要补到 `DependencyReader` 才能完整迁移依赖端点。

## 4. 已知问题

- `AnalysisReader` 中依赖方法与 `DependencyReader` 重复或应归入同一 seam。
- `AnalysisFake` 仍为依赖 endpoints 提供 fake，导致 legacy fake 过宽。
- 如果只迁三个已有方法而留下 imports，会让依赖语义继续分裂。

## 5. 上下游影响

- 上游: Graph HTTP handler、Graph service readmodel 注入、route tests、Agent tools register fake。
- 下游: `DependencyReader` production/fake Adapter。
- 外部接口: `/graph/analysis/imports`、`/transitive-deps`、`/circular-deps`、`/coupling` 路由行为必须保持兼容。

## 6. 约束与机会

- Neo4j `ImportRelations` / `ImportEntry` DTO 很小，可在 `query` 包中创建等价 DTO。
- `neo4jstore.DependencyAdapter` 已有 Neo4j client，可直接委托 `GetPackageImports`。
- `memstore.DependencyFake` 已有 call-recording 风格，可扩展 imports 测试。

## 7. 现状结论

可以实施。最小安全方案是先补齐 `DependencyReader.PackageImports`，再迁四个依赖 endpoints，并删除 legacy `AnalysisReader` 中对应方法。
