# 需求分析：Analysis API readmodel seam 收口

## 背景

Graph service 的主要 query 路径已收口到 readmodel seam，但 `/graph/analysis/*` 这组旧分析读接口仍在 `pkg/api/graph/analysis_handler.go` 中通过 `resolveProject` 直接拿 `*neo4j.Client` 并调用二十多个 Neo4j 方法。

这些接口服务代码导航、依赖关系、调用链、影响分析、质量报告和快照 diff，都是只读 graph analysis 查询。继续让 handler 直接持有 Neo4j client 会让 HTTP 参数解析、鉴权、错误响应和 graph analysis 查询实现混在同一层。

## 目标

- 新增 `query.AnalysisReader`，覆盖 `/graph/analysis/*` 使用的只读查询能力。
- 新增生产 `neo4jstore.AnalysisAdapter`，委托现有 Neo4j client 方法。
- 新增 `memstore.AnalysisFake`，用于 handler/service 测试。
- 扩展 `readmodel.Model` 和 Graph service `ReadModel` Interface，注入 analysis reader。
- 将 `analysis_handler.go` 的 `resolveProject` 改为返回 injected `AnalysisReader`。
- 移除 `analysis_handler.go` 对 `h.service.neo4jClient` 和 `*neo4j.Client` 的直接依赖。
- 保持 `/graph/analysis/*` route、query 参数、JSON response 和错误语义不变。

## 非目标

- 不改 Neo4j analysis Cypher 实现。
- 不移动 `pkg/graph/neo4j/analysis.go` DTO ownership。
- 不改 worker 的 IR 写入、增量分析或 graph write 状态机。
- 不改 RAG、agent tools、MCP 或 artifact 里对 Neo4j client 的使用。
- 不拆分 analysis reader 的子域；本切片先完成 seam 收口，后续再按导航/依赖/调用链等子域深化。

## 用户故事

- 作为维护者，我希望 analysis handler 只负责 HTTP 参数解析、鉴权和响应，不直接知道 Neo4j client。
- 作为测试维护者，我希望可以用 fake analysis reader 覆盖 `/graph/analysis/*` route，不需要真实 Neo4j。

## 输入输出

- 输入：`analysis_handler.go` 当前使用的 Neo4j read 方法。
- 输出：`query.AnalysisReader`、Neo4j Adapter、memstore fake、readmodel wiring、handler 调用迁移。

## 影响范围

- `pkg/api/graph/analysis_handler.go`
- `pkg/api/graph/service.go`
- `pkg/api/graph/service_readmodel_test.go`
- `pkg/graph/query/analysis.go`
- `pkg/graph/query/neo4jstore/analysis_adapter.go`
- `pkg/graph/query/memstore/analysis_fake.go`
- `pkg/graph/readmodel/model.go`
- 相关测试

## 约束

- 仍沿用现有 auth middleware 的 user id 校验。
- `resolveProject` 仍只解析 project id 和 reader 可用性，不在本切片新增 project owner 校验；保持既有行为。
- analysis reader 未注入时返回 503 `"Graph database unavailable"`，保持旧 `neo4jClient == nil` 时的状态码和文案。
- task-id、目录名、commit message 必须一致。

## 风险

- `AnalysisReader` 初版较宽，Interface depth 仍有限；但它先把 handler 与 Neo4j client 解耦，为后续按子域拆深做准备。
- 大量方法签名容易漏迁；需要静态搜索 `resolveProject`、`neo4jclient` 和 `h.service.neo4jClient`。
- handler route 测试需要用 fake reader 覆盖至少一个端到端路径，并保证未注入 reader 时仍返回 503。

## 验收标准

- `analysis_handler.go` 不再 import `pkg/graph/neo4j`。
- `analysis_handler.go` 不再直接读取 `h.service.neo4jClient`。
- `analysis_handler.go` 中所有 `resolveProject` 调用返回 `query.AnalysisReader`。
- `/graph/analysis/packages` 可通过 fake reader 返回 JSON。
- 未注入 analysis reader 时 analysis route 返回 503。
- 相关 Go 测试、server build、cmd build 通过。
