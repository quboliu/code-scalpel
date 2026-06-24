# 02 现状分析

## 文档信息

- Task ID: 202606241458-knowledge-query-dto-ownership
- 需求标题: 收口 Knowledge readmodel DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/graph/knowledge_graph.go`
- 关键服务: `Service.getCardsUaKnowledgeBaseGraph`
- 关键 adapter: `pkg/graph/query/neo4jstore/knowledge_adapter.go`
- 配置位置: 无

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/graph/query/knowledge.go` | 定义 Knowledge facts seam | 是 |
| `pkg/graph/query/neo4jstore/knowledge_adapter.go` | Neo4j Knowledge adapter | 是 |
| `pkg/graph/query/memstore/knowledge_fake.go` | Knowledge fake adapter | 是 |
| `pkg/graph/query/memstore/knowledge_fake_test.go` | fake 行为测试 | 是 |
| `pkg/api/graph/knowledge_graph.go` | Knowledge facts 转 GraphResponse | 是 |
| `pkg/api/graph/knowledge_graph_test.go` | KnowledgeGraph 行为测试 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
GET /projects/:id/graph/knowledge
  -> Service.GetCardsUaKnowledgeGraph
  -> Service.getCardsUaKnowledgeBaseGraph
  -> query.KnowledgeReader.ReadKnowledgeFacts
  -> neo4jstore.KnowledgeAdapter
  -> neo4j.Client.GetProjectKnowledgeFacts
```

### 2.2 关键调用说明

- `GetProjectKnowledgeFacts` 返回 stable-ID `neo4j.GraphData`，不是 UI sampler，也不使用 elementId 作为 public ID。
- `graphResponseFromKnowledgeFacts` 当前接收 `*neo4j.GraphData`，再调用 `graphNodesFromNeo4j` 和 `layoutVersionFromNodes`。
- `BuildCardsUaKnowledgeGraph` 消费 `GraphResponse`，后续 semantic assets merge 与本轮 seam 无关。

## 3. 当前实现机制

### 3.1 功能行为

- Knowledge facts 保留 node `Properties`，其中 `layout_version` 用于 API graph response。
- Edge 直接透传 `source`、`target`、`type`、`properties`。
- KnowledgeGraph response cache 以 project + graph version 为 key。

### 3.2 关键逻辑

- `KnowledgeFake` 以 projectID 为 key seed facts，并记录 `maxNodes`。
- API graph 测试通过 fake 验证 service 使用注入 reader。

### 3.3 已有保护/约束

- `GetCardsUaKnowledgeGraph` 会先做 project access 校验。
- 未配置 `knowledgeReader` 时返回 `ErrCardsUaKnowledgeGraphNotAvailable`。

## 4. 已知问题

- query seam 仍泄漏 `neo4jclient.GraphData`。
- memstore fake 和 API test fixture 都使用 Neo4j DTO。
- adapter 没有 mapping 测试，字段保真只能靠较上层测试间接覆盖。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards UA KnowledgeGraph
- graph readmodel query seam
- Neo4j adapter
- memstore fake

### 5.2 相关接口

- Go 内部接口 `query.KnowledgeReader`
- HTTP KnowledgeGraph response 不变

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- Neo4j client 仍负责查询 stable-ID facts。

### 6.2 下游影响

- API graph 的 Knowledge facts 转换需要读 query DTO。
- DomainGraph / CodeGraph / GraphBrowse 不应在本轮被牵动。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，Knowledge seam 仍暴露 Neo4j DTO。
- 主要缺口: 缺少 query-owned graph facts DTO 和 adapter mapping。
- 后续设计重点: 控制范围，只处理 Knowledge facts，而不是全局 GraphResponse DTO。
