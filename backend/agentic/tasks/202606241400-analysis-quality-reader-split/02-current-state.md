# 02 现状分析

## 文档信息

- Task ID: 202606241400-analysis-quality-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 质量端点
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/graph/analysis_handler.go`
- `pkg/api/graph/service.go`
- `pkg/graph/query/analysis.go`
- `pkg/graph/query/quality.go`
- `pkg/graph/query/neo4jstore/quality_adapter.go`
- `pkg/graph/query/memstore/quality_fake.go`
- `pkg/graph/query/neo4jstore/analysis_adapter.go`
- `pkg/graph/query/memstore/analysis_fake.go`

## 2. 关键路径

1. `pkg/graph/readmodel.Model` 已经持有并暴露 `QualityReader()`。
2. Graph service `ReadModel` Interface 尚未声明 `QualityReader()`，`Service` 也未保存 `qualityReader`。
3. `analysis_handler.go` 中 `DetectWriteConflicts`、`GetComplexityReport`、`DetectDeadCode`、`GetGoroutineLaunches` 仍通过 `resolveProject` 获取 `AnalysisReader`。
4. `query.QualityReader` 已完整覆盖四个质量能力，并已有 production Adapter 与 mem fake。

## 3. 调用链与依赖关系

- Agent graph tools 已经通过 `QualityReader` 使用质量分析能力。
- Graph HTTP analysis handler 仍通过 `AnalysisReader` 使用同一组能力。
- `AnalysisAdapter` 对质量方法只是委托 Neo4j client，删除后 production 行为可由 `QualityAdapter` 接管。

## 4. 已知问题

- `AnalysisReader` 中质量方法与 `QualityReader` 重复。
- `AnalysisFake` 仍为质量 endpoints 提供 fake，导致 legacy fake 继续偏宽。
- Graph service 的本地 `ReadModel` Interface 落后于 production readmodel 的实际能力。

## 5. 上下游影响

- 上游: Graph HTTP handler、Graph service readmodel 注入、route tests。
- 下游: `QualityReader` production/fake Adapter。
- 外部接口: `/graph/analysis/write-conflicts`、`/complexity`、`/dead-code`、`/goroutines` 路由行为必须保持兼容。

## 6. 约束与机会

- `QualityReader` 已有完整 query DTO 和 Neo4j DTO 映射，不需要新增 DTO。
- `memstore.QualityFake` 已有 call-recording 风格，可直接用于 HTTP route 测试。
- 本切片完成后 `AnalysisReader` 只剩 snapshot 语义，下一步可以考虑改名或替换为 `SnapshotReader`。

## 7. 现状结论

可以实施。最小安全方案是让 Graph service 注入 `QualityReader`，再迁四个质量 endpoints，并删除 legacy `AnalysisReader` 中对应方法。
