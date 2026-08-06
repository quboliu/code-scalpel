# 02 现状分析

## 文档信息

- Task ID: 202606241254-agent-callgraph-query-seam
- 需求标题: 收口 Agent 调用关系 Graph tools 的 readmodel seam
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

- `pkg/agent/tools/calls.go`
- `pkg/agent/tools/register.go`
- `pkg/graph/neo4j/analysis.go`
- `pkg/graph/query/analysis.go`
- `pkg/graph/readmodel/model.go`

## 2. 关键路径

1. `RegisterGraphTools` 注册 graph tools。
2. `calls.go` 中四个工具保存 `Client *neo4j.Client`。
3. 工具执行时直接调用 `GetCallers`、`GetCallees`、`GetCallPath`、`GetCallHotspots`。
4. Neo4j client 在 `analysis.go` 内执行 CALLS 相关 Cypher 并返回 DTO。

## 3. 调用链与依赖关系

- Agent tool 层当前同时负责 tool schema、参数校验和存储 client 调用。
- `query.AnalysisReader` 已包含调用关系方法，但它是 legacy 粗 Interface，覆盖导航、包依赖、类型关系、质量分析等多类语义。
- `readmodel.Model` 已暴露多个 role-shaped reader，包括 `NavigationReader()` 和 `DependencyReader()`。

## 4. 已知问题

- `calls.go` 对 Neo4j client 的依赖让工具执行测试不能使用轻量 fake。
- 调用关系能力缺少独立 seam，后续替换实现或调整 DTO 时容易影响调用方。
- 注册器里 readmodel seam 与 client direct wiring 混杂，局部架构方向不一致。

## 5. 上下游影响

- 上游: Agent registry、统一 Agent Harness、Draw/QA 等使用调用关系工具的 agent 场景。
- 下游: Neo4j CALLS 查询、readmodel production wiring、memstore fake。
- 外部接口: Agent tool 名称、参数和 JSON 字段必须保持兼容。

## 6. 约束与机会

- 既有 Neo4j client 方法可直接作为 production Adapter 实现来源。
- 四个工具都在同一文件，且语义都围绕 CALLS 调用图，适合一个内聚切片。
- query/readmodel 目录已有 `NavigationReader` 与 `DependencyReader` 模式，可沿用实现节奏。

## 7. 现状结论

可以实施。最小安全方案是新增 `query.CallGraphReader`，迁移 `calls.go` 四个工具，不触碰其他直连工具。
