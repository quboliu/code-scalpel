# 02 现状分析

## 文档信息

- Task ID: 202606241351-analysis-entity-relation-reader-split
- 需求标题: 从 legacy AnalysisReader 拆出 Graph analysis 实体关系端点
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/graph/analysis_handler.go`
- `pkg/api/graph/service.go`
- `pkg/graph/query/analysis.go`
- `pkg/graph/query/entity_relation.go`
- `pkg/graph/query/neo4jstore/entity_relation_adapter.go`
- `pkg/graph/query/memstore/entity_relation_fake.go`
- `pkg/graph/query/neo4jstore/analysis_adapter.go`
- `pkg/graph/query/memstore/analysis_fake.go`

## 2. 关键路径

1. `pkg/graph/readmodel.Model` 已经持有并暴露 `EntityRelationReader()`。
2. Graph service `ReadModel` Interface 尚未声明 `EntityRelationReader()`，`Service` 也未保存 `entityRelationReader`。
3. `analysis_handler.go` 中 `AnalyzeImpact`、`GetImplementations`、`GetInterfacesOf`、`GetFieldAccess` 仍通过 `resolveProject` 获取 `AnalysisReader`。
4. `query.EntityRelationReader` 已完整覆盖四个实体关系能力，并已有 production Adapter 与 mem fake。

## 3. 调用链与依赖关系

- Agent graph tools 已经通过 `EntityRelationReader` 使用实体关系能力。
- Graph HTTP analysis handler 仍通过 `AnalysisReader` 使用同一组能力。
- `AnalysisAdapter` 对实体关系方法只是委托 Neo4j client，删除后 production 行为可由 `EntityRelationAdapter` 接管。

## 4. 已知问题

- `AnalysisReader` 中实体关系方法与 `EntityRelationReader` 重复。
- `AnalysisFake` 仍为实体关系 endpoints 提供 fake，导致 legacy fake 继续偏宽。
- Graph service 的本地 `ReadModel` Interface 落后于 production readmodel 的实际能力。
- `/write-conflicts` 当前在 HTTP analysis 中靠近字段访问，但 query 层和 Agent tools 已把它归入 `QualityReader`；本切片不应改变该归属。

## 5. 上下游影响

- 上游: Graph HTTP handler、Graph service readmodel 注入、route tests。
- 下游: `EntityRelationReader` production/fake Adapter。
- 外部接口: `/graph/analysis/impact`、`/implementations`、`/interfaces-of`、`/field-access` 路由行为必须保持兼容。

## 6. 约束与机会

- `EntityRelationReader` 已有完整 query DTO 和 Neo4j DTO 映射，不需要新增 DTO。
- `memstore.EntityRelationFake` 已有 call-recording 风格，可直接用于 HTTP route 测试。
- `DetectWriteConflicts` 将随质量 endpoints 一起迁到 `QualityReader`，避免重复定义到 entity relation seam。

## 7. 现状结论

可以实施。最小安全方案是让 Graph service 注入 `EntityRelationReader`，再迁四个实体关系 endpoints，并删除 legacy `AnalysisReader` 中对应方法。
