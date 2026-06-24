# 需求分析

## 背景

GraphBrowseReader 的 ProjectGraph、Subgraph 与 LayoutCommunities 已经使用 `pkg/graph/query` 自有 DTO，但 PackageGraph 仍直接返回 `pkg/graph/neo4j` 的 `PackageGraphData`。这让 API 层和 memstore fake 在 query seam 上继续依赖 Neo4j DTO，削弱 query readmodel 的接口深度和 locality。

## 目标

- 将 PackageGraph 的读取接口改为 query-owned DTO。
- 将 Neo4j PackageGraph DTO 映射集中在 `pkg/graph/query/neo4jstore` adapter 内。
- 让 API 层和 memstore fake 不再因 PackageGraph 认识 `neo4jclient.PackageGraphData`。
- 保持 HTTP response schema 与现有行为不变。

## 非目标

- 不重构 PackageStructure；它仍是 GraphBrowse seam 的剩余遗留 Neo4j DTO。
- 不调整 Neo4j 查询实现和 Cypher。
- 不改 HTTP handler、路由、鉴权或前端调用协议。
- 不处理 Dependabot 安全告警。

## 用户故事

作为维护 Graph readmodel 的开发者，我希望 PackageGraph 的 query interface 不泄漏 Neo4j DTO，使 API 层测试可以通过 query seam 构造数据，而不需要理解存储 adapter 的内部类型。

## 输入输出

- 输入：`projectID`。
- 输出：PackageGraph query DTO，包含 package 节点列表和 package 间聚合调用边。
- 外部 API 输出保持 `PackageGraphResponse` 不变。

## 影响范围

- `pkg/graph/query`：GraphBrowseReader interface 与 PackageGraph DTO。
- `pkg/graph/query/neo4jstore`：Neo4j DTO 到 query DTO 的 adapter 映射。
- `pkg/graph/query/memstore`：fake 数据类型。
- `pkg/api/graph`：测试夹具从 Neo4j DTO 改为 query DTO；服务映射逻辑保持字段语义。

## 约束

- 先完成需求、现状、设计文档，再改代码。
- 不扩大到 PackageStructure。
- 变更必须保持 PackageGraph HTTP response schema 不变。
- 提交 message 必须包含一致的 `task:`。

## 风险

- 字段映射漏项会导致 package graph 统计丢失。
- query DTO 与 Neo4j DTO 字段暂时同形，容易误以为 adapter 没有价值；本轮要通过测试固定 seam ownership。

## 验收标准

- `GraphBrowseReader.PackageGraph` 返回 `*query.PackageGraphData`。
- `pkg/api/graph` 和 `pkg/graph/query/memstore` 不再为 PackageGraph 使用 `neo4jclient.PackageGraphData`。
- adapter 映射测试覆盖 PackageGraph 节点和边字段。
- 目标测试与构建通过。
