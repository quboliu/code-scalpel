# 05 交付总结

## 文档信息

- Task ID: 202606241248-agent-dependency-query-seam
- 需求标题: 收口 Agent 包依赖 Graph tools 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex

## 1. 交付内容

本切片把 `get_transitive_deps`、`detect_circular_deps`、`get_coupling_report` 三个 Agent graph tools 从 `*neo4j.Client` 直连迁移到 `query.DependencyReader`。

核心交付：

- 新增 `query.DependencyReader` 及包依赖 DTO。
- 新增 `neo4jstore.DependencyAdapter`，生产环境继续复用既有 Neo4j client 查询。
- 新增 `memstore.DependencyFake` 与 fake 单测。
- 扩展 `readmodel.Model`，提供 `DependencyReader()`。
- 扩展 `RegisterGraphTools` 的 `GraphReadModel` Interface，把 dependency reader 注入三个工具。
- 新增 Agent tools 执行测试，验证参数透传、返回值和 reader 缺失错误。

## 2. 关键决策

- 不让 `deps.go` 依赖 legacy `AnalysisReader`，而是新增更窄的 `DependencyReader`。这避免工具层知道过多图谱分析能力，符合逐步拆分粗 Interface 的方向。
- query 层新增包依赖 DTO，避免新的 Agent tool 继续暴露 `pkg/graph/neo4j` 类型。
- Neo4j Cypher 与数据模型不变，降低行为回归风险。

## 3. 验证结果

- `go test -count=1 ./pkg/agent/tools ./pkg/graph/query/... ./pkg/graph/readmodel` 通过。
- `go test -count=1 ./pkg/agent/... ./pkg/api/...` 通过。
- `go build ./cmd/server` 通过。
- `deps.go` 静态搜索确认无 Neo4j client 依赖。
- `git diff --check` 通过。

## 4. 未完成项与后续建议

- `calls.go`、`types.go`、`quality.go`、`search.go` 仍有 Agent graph tools 直连 Neo4j client。
- legacy `query.AnalysisReader` 仍较宽，后续可以继续按 role-shaped seam 分拆。
- HTTP analysis handler、MCP server、artifact loader 仍有各自 Neo4j 直连，后续需按调用方语义单独评估。
- Dependabot 安全告警按用户决策暂不处理。

## 5. 闭环结论

本任务已闭环。三个包依赖类工具已经从存储 client 直连收口到 readmodel seam，并通过相关测试、较宽包测试、server 构建和静态检查。
