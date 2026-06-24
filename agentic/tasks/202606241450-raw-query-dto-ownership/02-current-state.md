# 02 现状分析

## 文档信息

- Task ID: 202606241450-raw-query-dto-ownership
- 需求标题: 收口 Raw readmodel DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/graph/handler.go` 的 Cypher 查询 handler、`pkg/agent/tools/search.go` 的 `ExecuteCypherTool`
- 关键服务: `pkg/api/graph/service.go` 的 `rawCypher` 与 `ExecuteQuery`
- 关键页面: 无直接前端改动，后端继续输出原 Cypher query JSON
- 配置位置: 无

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/graph/query/raw.go` | 定义 Raw Cypher readmodel seam | 是 |
| `pkg/graph/query/neo4jstore/raw_adapter.go` | Neo4j Raw adapter | 是 |
| `pkg/graph/query/memstore/raw_fake.go` | Raw fake adapter | 是 |
| `pkg/api/graph/service.go` | API service 调用 RawReader | 是 |
| `pkg/api/graph/unified_qa_panels.go` | 从 typed tool result 回填 QA panels | 是 |
| `pkg/api/graph/unified_qa_panels_test.go` | QA panel 行为回归测试 | 是 |
| `pkg/agent/broadcaster.go` | typed result 注释说明 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
HTTP Cypher 请求 / execute_cypher tool
  -> graph.Service.rawCypher 或 ExecuteCypherTool.Execute
  -> query.RawReader.RawCypher
  -> neo4jstore.RawAdapter
  -> neo4j.Client.ExecuteCypherQuery
```

### 2.2 关键调用说明

- `neo4j.Client.ExecuteCypherQuery` 负责只读校验、`projectId` 参数传入、rows 序列化和 maxRows 限制。
- `query.RawReader` 当前直接返回 `*neo4jclient.CypherQueryResult`。
- `qaPanels.observeStepComplete` 当前只识别 `*neo4jclient.CypherQueryResult`，并从 rows 中提取 `_labels` / `_startElementId` 等序列化节点和边。

## 3. 当前实现机制

### 3.1 功能行为

- HTTP Cypher 查询返回 `columns`、`rows`、`total_rows`、`cypher`。
- agent 的 `execute_cypher` 返回 typed result，QA panels 在 session_done 时把表格塞进 `done` 事件。
- 若 rows 里包含序列化 node/relationship map，QA panels 同步构造 graph panel。

### 3.2 关键逻辑

- `RawFake` 拒绝 Raw Cypher，作为测试中避免误用 escape hatch 的 tripwire。
- Neo4j adapter 当前没有 mapping，直接透传底层 DTO。

### 3.3 已有保护/约束

- `ValidateReadOnlyCypher` 禁止写操作。
- API service 在 `ExecuteQuery` 前做 project access 校验。
- `ExecuteCypherTool` 把 `max_rows` 限制到 200。

## 4. 已知问题

- `query/raw.go` 直接导入 `pkg/graph/neo4j`。
- `memstore/raw_fake.go` 为返回类型被迫导入 Neo4j DTO。
- `unified_qa_panels.go` 注释和类型断言仍把 Raw result 视为 Neo4j DTO。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- graph query seam
- Neo4j adapter
- agent typed tool result
- API graph QA panels

### 5.2 相关接口

- Go 内部接口 `query.RawReader`
- HTTP Cypher response JSON 不变

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- `neo4j.Client.ExecuteCypherQuery` 仍作为唯一生产取数实现。

### 6.2 下游影响

- API service、agent tool、QA panels 需要识别 query DTO。
- 其他 graph browse / knowledge subgraph DTO 泄漏点不在本轮处理。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，Raw seam 仍暴露 Neo4j DTO。
- 主要缺口: 缺少 query-owned Raw result DTO 和 adapter mapping。
- 后续设计重点: 只迁移 DTO ownership，不改变 Raw Cypher 行为。
