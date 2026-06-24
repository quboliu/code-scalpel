# 01 需求分析

## 文档信息

- Task ID: 202606241506-graph-browse-graphdata-dto-ownership
- 需求标题: 收口 GraphBrowse GraphData DTO ownership
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: 持续 graph readmodel seam 重构

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 的 graph readmodel seam 正在从 `pkg/graph/neo4j` 存储 DTO 迁移到 `pkg/graph/query` 自有 DTO。上一轮已将 Knowledge facts 迁移到 query-owned `GraphData`，为 GraphBrowse 的项目图与 subgraph 迁移提供了基础 DTO。

### 1.2 触发原因

`query.GraphBrowseReader` 仍在 `ProjectGraph`、`SubgraphByEntityIDs`、`SubgraphByNames` 三个方法上直接返回 `neo4jclient.GraphData`。这让 API graph、QA panel enrichment 和 memstore fake 继续依赖 Neo4j GraphData。

### 1.3 当前痛点

- GraphBrowse seam 对 Neo4j DTO 的依赖仍然穿透到 API graph。
- unified QA panels 的 subgraph fetcher 返回 Neo4j GraphData，跟新的 query GraphData 方向不一致。
- GraphBrowseFake 的 project/subgraph fixtures 仍使用 Neo4j Node/Edge。

## 2. 目标与非目标

### 2.1 目标

- 将 `GraphBrowseReader.ProjectGraph`、`SubgraphByEntityIDs`、`SubgraphByNames` 返回类型迁移为 `*query.GraphData`。
- 复用 query-owned `GraphData / GraphNode / GraphEdge`。
- 更新 Neo4j adapter mapping、memstore fake、API graph service、unified QA panels 和相关测试。
- 保持 HTTP GraphResponse、QA graph panel、legacy QA graph enrichment 行为不变。

### 2.2 非目标

- 不迁移 `LayoutCommunitiesData`。
- 不迁移 `PackageGraphData` 或 `PackageStructureData`。
- 不修改 `GraphResponse.Edges []neo4j.Edge` 公共响应结构。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为维护 graph readmodel 的工程师，我希望 GraphBrowse 的基础图数据返回 query DTO，以便 API graph 不直接依赖 Neo4j GraphData。
2. 作为 QA 用户，我希望 typed result 和 subgraph enrichment 仍能补全 graph panel，以便 DTO 收口不造成问答侧栏退化。
3. 作为测试维护者，我希望 GraphBrowseFake 的项目图和 subgraph fixture 使用 query DTO，以便 fake adapter 与 production seam 对齐。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进项目重构。
- 系统输入: AGENTS.md workflow 与 graph readmodel seam 迁移方向。
- 依赖输入: 现有 Neo4j `GetProjectGraph` / `GetSubgraphByEntityIDs` / `GetSubgraphByNames`。

### 4.2 输出

- 页面/接口输出: project graph 和 QA graph panel JSON 不变。
- 数据输出: GraphBrowse 基础 graph seam 返回 query-owned `GraphData`。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/graph/query`
- `pkg/graph/query/neo4jstore`
- `pkg/graph/query/memstore`
- `pkg/api/graph`

### 5.2 涉及接口

- Go 内部接口 `query.GraphBrowseReader`
- HTTP API contract 不变

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无数据库 schema 或存储迁移。

### 5.5 涉及部署/运维

- 无部署脚本变更。

## 6. 约束条件

- 技术约束: `query.GraphData` 必须保留 node/edge properties，以承载 layout 和关系 metadata。
- 时间约束: 本轮只做 GraphData 子集，不处理 package/layout DTO。
- 兼容性约束: HTTP GraphResponse 与 QA panel event shape 保持兼容。
- 安全/权限约束: 继续依赖现有 project access 校验。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| QA panel subgraph fetcher 类型未同步 | graph panel 缺边或编译失败 | 中 | 同步迁移 `subgraphFetcher` 和 panel 测试 |
| ProjectGraph layout version 丢失 | graph view 布局版本为空 | 中 | 复用 query graph conversion helper 并跑 graph browse 测试 |
| 误把 package/layout DTO 一起迁移 | 提交范围过大，风险升高 | 中 | 设计明确只迁移三条 GraphData 方法 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | GraphBrowse 三个 GraphData 方法不再返回 Neo4j DTO | `graph_browse.go` 的 `ProjectGraph/Subgraph*` 返回 `*query.GraphData` | US-1 |
| AC-2 | QA graph enrichment 行为保持 | unified QA panel 和 QA subgraph readmodel 测试通过 | US-2 |
| AC-3 | Fake adapter 对齐 query DTO | `GraphBrowseFake` project/subgraph fields 使用 `*query.GraphData` | US-3 |
| AC-4 | 大范围回归通过 | API graph、query、readmodel、API/agent 回归和 server build 通过 | 全部 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
