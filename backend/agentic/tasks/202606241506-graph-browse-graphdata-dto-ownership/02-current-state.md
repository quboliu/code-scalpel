# 02 现状分析

## 文档信息

- Task ID: 202606241506-graph-browse-graphdata-dto-ownership
- 需求标题: 收口 GraphBrowse GraphData DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/graph/service.go` 的 `GetProjectGraph` 与 legacy QA graph enrichment
- QA 入口: `pkg/api/graph/unified_qa.go`、`pkg/api/graph/unified_qa_panels.go`
- readmodel seam: `pkg/graph/query/graph_browse.go`
- adapter: `pkg/graph/query/neo4jstore/graph_browse_adapter.go`
- fake: `pkg/graph/query/memstore/graph_browse_fake.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/graph/query/graph_browse.go` | GraphBrowseReader interface | 是 |
| `pkg/graph/query/neo4jstore/graph_browse_adapter.go` | Neo4j browse adapter | 是 |
| `pkg/graph/query/neo4jstore/graph_data_adapter.go` | 通用 Neo4j GraphData mapping | 是 |
| `pkg/graph/query/memstore/graph_browse_fake.go` | GraphBrowse fake | 是 |
| `pkg/api/graph/service.go` | ProjectGraph 与 legacy QA enrichment | 是 |
| `pkg/api/graph/unified_qa.go` | unified QA subgraph 注入 | 是 |
| `pkg/api/graph/unified_qa_panels.go` | QA panel graph enrichment | 是 |
| 相关测试文件 | GraphBrowse / QA panel 行为测试 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
GET project graph / QA graph enrichment
  -> graph.Service
  -> query.GraphBrowseReader.ProjectGraph/Subgraph*
  -> neo4jstore.GraphBrowseAdapter
  -> neo4j.Client.GetProjectGraph/GetSubgraph*
```

### 2.2 关键调用说明

- `ProjectGraph` 用于 `/graph` project graph response，当前 API 层把 Neo4j nodes/edges 转成 `GraphResponse`。
- `SubgraphByEntityIDs` 用于 unified QA panels 按 typed result entity id 补边。
- `SubgraphByNames` 用于 legacy QA response 按 source name 补图。

## 3. 当前实现机制

### 3.1 功能行为

- Project graph response 使用 `graphNodesFromNeo4j` 提升 layout fields，并直接透传 edges。
- unified QA panels 通过 injected `subgraphFetcher` 获取 subgraph，再折叠 nodes/edges 到 graph panel。
- GraphBrowseFake 记录 subgraph call 参数，供测试断言 project scope 和原始顺序。

### 3.2 关键逻辑

- GraphBrowseReader 当前同时承载三类 shape：基础 GraphData、LayoutCommunities、PackageGraph/PackageStructure。
- 本轮只迁移基础 GraphData，保留其他 shape 后续迁移。

### 3.3 已有保护/约束

- API service 会先做 project access 校验。
- QA graph enrichment 对 subgraph fetch 失败是 best-effort，不影响答案。

## 4. 已知问题

- `GraphBrowseReader` 的基础 graph methods 直接暴露 `neo4jclient.GraphData`。
- QA panels 的 subgraph fetcher 类型仍绑定 Neo4j DTO。
- memstore fake 的基础 graph fixture 仍用 Neo4j Node/Edge。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- graph browse readmodel seam
- graph API response conversion
- unified QA side-panel accumulator
- memstore fake adapter

### 5.2 相关接口

- Go 内部接口 `query.GraphBrowseReader`
- HTTP / SSE shape 不变

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- Neo4j client 仍负责真实 project graph 与 subgraph 查询。

### 6.2 下游影响

- API graph conversion 需要读 query DTO。
- QA panels 需要读 query DTO。
- Layout / Package DTO 仍保持现状。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，GraphBrowse 基础 graph methods 仍泄漏 Neo4j DTO。
- 主要缺口: 缺少 GraphBrowse adapter mapping 与 fake/query DTO 迁移。
- 后续设计重点: 只迁移三条 GraphData 方法，保持 package/layout DTO 在后续切片处理。
