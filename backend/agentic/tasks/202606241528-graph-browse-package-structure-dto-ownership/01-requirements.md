# 需求分析

## 背景

GraphBrowseReader 的 ProjectGraph、Subgraph、LayoutCommunities 与 PackageGraph 已经改为 `pkg/graph/query` 自有 DTO。`PackageStructure` 仍直接返回 `pkg/graph/neo4j` 的 `PackageStructureData`，导致 query seam 仍暴露存储 adapter 的内部类型。

## 目标

- 将 `GraphBrowseReader.PackageStructure` 改为返回 query-owned DTO。
- 将 Neo4j `PackageStructureData` 到 query DTO 的映射集中在 `pkg/graph/query/neo4jstore` adapter 内。
- 让 API 层与 memstore fake 不再为 PackageStructure 依赖 Neo4j DTO。
- 保持 HTTP `PackageStructureResponse` schema 与行为不变。

## 非目标

- 不修改 Neo4j Cypher 查询和 graph storage client 的数据结构。
- 不调整 HTTP handler、route、鉴权或前端交互。
- 不处理 Dependabot 安全告警。
- 不重构 GraphBrowseReader 的整体拆分；本轮只完成剩余 DTO ownership 收口。

## 用户故事

作为维护 graph readmodel 的开发者，我希望 GraphBrowseReader 的所有浏览类方法都使用 query seam 自有 DTO，使调用者和测试只依赖 readmodel interface，而不需要认识 Neo4j adapter 的实现细节。

## 输入输出

- 输入：`projectID` 与 `packageName`。
- 输出：PackageStructure query DTO，包含包名、包内实体列表和包内关系边。
- 外部 API 输出保持 `PackageStructureResponse` 不变。

## 影响范围

- `pkg/graph/query`：新增 PackageStructure query DTO，并修改 `GraphBrowseReader` interface。
- `pkg/graph/query/neo4jstore`：新增 PackageStructure adapter 映射与字段保持测试。
- `pkg/graph/query/memstore`：fake 数据类型从 Neo4j DTO 切换为 query DTO。
- `pkg/api/graph`：测试夹具从 Neo4j DTO 切换为 query DTO；service 字段映射保持行为。

## 约束

- 先完成需求、现状、设计文档，再改代码。
- 不改变 HTTP JSON 字段。
- 字段映射必须覆盖 package name、entity 字段和 internal edge 字段。
- 提交 message 必须包含一致的 `task:`。

## 风险

- `PackageEntityNodeData` 的 `MethodCount`、`InCalls`、`OutCalls` 漏映射会导致包内部结构视图统计错误。
- `PackageInternalEdgeData` 的 `Type` 或 `Count` 漏映射会导致关系视图信息丢失。

## 验收标准

- `GraphBrowseReader.PackageStructure` 返回 `*query.PackageStructureData`。
- API 层和 memstore fake 不再为 PackageStructure 使用 `neo4jclient.PackageStructureData`。
- `neo4jstore` adapter 有 PackageStructure 字段保持测试。
- 目标测试、宽范围 API/agent 测试、server 构建与 diff 检查通过。
