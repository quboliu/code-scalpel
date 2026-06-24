# 02 现状分析

## 文档信息

- Task ID: 202606241515-graph-browse-layout-dto-ownership
- 需求标题: 收口 GraphBrowse LayoutCommunities DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/graph/handler.go` 的 `GetLayoutCommunities`
- 关键服务: `pkg/api/graph/service.go` 的 `GetLayoutCommunities`
- readmodel seam: `pkg/graph/query/graph_browse.go`
- adapter: `pkg/graph/query/neo4jstore/graph_browse_adapter.go`
- fake: `pkg/graph/query/memstore/graph_browse_fake.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/graph/query/graph_browse.go` | GraphBrowseReader interface | 是 |
| `pkg/graph/query/neo4jstore/graph_browse_adapter.go` | Neo4j browse adapter | 是 |
| `pkg/graph/query/memstore/graph_browse_fake.go` | GraphBrowse fake | 是 |
| `pkg/api/graph/service.go` | LayoutCommunities response 转换 | 是 |
| `pkg/api/graph/graph_browse_readmodel_test.go` | API graph readmodel 测试 | 是 |
| `pkg/graph/query/memstore/graph_browse_fake_test.go` | fake 测试 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
GET /projects/:id/graph/layout/communities
  -> graph.Service.GetLayoutCommunities
  -> query.GraphBrowseReader.LayoutCommunities
  -> neo4jstore.GraphBrowseAdapter
  -> neo4j.Client.GetLayoutCommunities
```

### 2.2 关键调用说明

- Neo4j client 返回 `LayoutCommunitiesData{LayoutVersion, Communities, Edges}`。
- API service 将它转换为 `LayoutCommunitiesResponse`，并加入 `GraphVersion`。
- 当前 fake 直接 seed `neo4jclient.LayoutCommunitiesData`。

## 3. 当前实现机制

### 3.1 功能行为

- `GraphVersion` 来自 `buildProjectVersion`。
- `LayoutVersion` 来自 layout community readmodel。
- community rows 包含坐标、节点数、内外权重。
- edge rows 包含 community pair、semantic class 和 edge count。

### 3.2 关键逻辑

- 当 Neo4j 没有 layout version 时返回空 layout DTO，而不是错误。
- API 层保持空 slice 或 nil slice 的现有 JSON 行为，不在本轮额外 normalize。

### 3.3 已有保护/约束

- API service 先做 project access 校验。
- 未配置 browse reader 时返回 `ErrGraphReadModelNotConfigured`。

## 4. 已知问题

- `GraphBrowseReader.LayoutCommunities` 仍返回 `neo4jclient.LayoutCommunitiesData`。
- `GraphBrowseFake.LayoutData` 仍使用 Neo4j DTO。
- adapter 无字段保真单测。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- graph browse readmodel seam
- layout communities API response
- Neo4j adapter
- memstore fake

### 5.2 相关接口

- Go 内部接口 `query.GraphBrowseReader`
- HTTP response 不变

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- Neo4j client 仍负责真实 layout communities 查询。

### 6.2 下游影响

- API graph service 需要读 query DTO。
- GraphBrowseFake fixture 需要迁移。
- PackageGraph / PackageStructure 不受本轮影响。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，LayoutCommunities seam 仍暴露 Neo4j DTO。
- 主要缺口: 缺少 query-owned layout DTO 和 adapter mapping。
- 后续设计重点: 单独迁移 LayoutCommunities，保持 package graph DTO 后续处理。
