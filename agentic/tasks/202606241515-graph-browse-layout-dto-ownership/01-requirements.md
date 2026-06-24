# 01 需求分析

## 文档信息

- Task ID: 202606241515-graph-browse-layout-dto-ownership
- 需求标题: 收口 GraphBrowse LayoutCommunities DTO ownership
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: 持续 graph readmodel seam 重构

## 1. 需求背景

### 1.1 业务背景

GraphBrowse readmodel seam 正在逐步从 `pkg/graph/neo4j` 存储 DTO 迁移到 `pkg/graph/query` 自有 DTO。上一轮已完成 `ProjectGraph/Subgraph` 的基础 `GraphData` 迁移，本轮继续处理较小且独立的 `LayoutCommunities` DTO。

### 1.2 触发原因

`query.GraphBrowseReader.LayoutCommunities` 仍直接返回 `neo4jclient.LayoutCommunitiesData`，导致 API graph 和 memstore fake 继续依赖 Neo4j layout DTO。

### 1.3 当前痛点

- GraphBrowse seam 对 layout DTO 的 ownership 仍不清晰。
- memstore fake 的 layout fixture 使用 Neo4j DTO。
- Neo4j adapter 仍直接透传 layout readmodel，不具备字段保真单测。

## 2. 目标与非目标

### 2.1 目标

- 在 `pkg/graph/query` 中定义 query-owned LayoutCommunities DTO。
- 将 `GraphBrowseReader.LayoutCommunities`、Neo4j adapter、memstore fake、API service 转换迁移到 query DTO。
- 保持 `/graph/layout/communities` HTTP JSON response 不变。
- 保留 `LayoutVersion`、community metrics 和 community edge metrics。

### 2.2 非目标

- 不迁移 `PackageGraphData`。
- 不迁移 `PackageStructureData`。
- 不修改 layout precompute / Neo4j 查询逻辑。
- 不处理 Dependabot 安全告警。

## 3. 用户故事（User Stories）

1. 作为维护 graph readmodel 的工程师，我希望 LayoutCommunities seam 返回 query 自有 DTO，以便 API graph 不直接依赖 Neo4j layout DTO。
2. 作为 graph map 用户，我希望 layout communities response 保持稳定，以便图谱地图视图不受内部 DTO 重构影响。
3. 作为测试维护者，我希望 GraphBrowseFake 的 layout fixture 使用 query DTO，以便 fake adapter 与 production seam 对齐。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续推进项目重构。
- 系统输入: AGENTS.md workflow 与 graph readmodel seam 迁移方向。
- 依赖输入: Neo4j `GetLayoutCommunities` 当前返回 layout version、community rows、community edge rows。

### 4.2 输出

- 页面/接口输出: `/graph/layout/communities` JSON 不变。
- 数据输出: `GraphBrowseReader.LayoutCommunities` 返回 query-owned layout DTO。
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

- 技术约束: query DTO 必须完整承载 `layout_version`、community 坐标/计数/权重和 community edge 聚合指标。
- 时间约束: 本轮只做 LayoutCommunities，不处理 package graph。
- 兼容性约束: HTTP response shape 保持兼容。
- 安全/权限约束: 继续依赖现有 project access 校验。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| adapter mapping 漏字段 | 地图 L1 community 视图指标缺失 | 中 | 新增 adapter mapping 单测并跑 API graph 测试 |
| API response shape 变化 | 前端 graph map 解析失败 | 低 | 保持 `LayoutCommunitiesResponse` 不变 |
| 误迁移 package graph | 提交范围扩大 | 中 | 明确本轮只改 `LayoutCommunities` |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | LayoutCommunities 不再返回 Neo4j DTO | `GraphBrowseReader.LayoutCommunities` 返回 `*query.LayoutCommunitiesData` | US-1 |
| AC-2 | API response 行为不变 | API graph layout / graph browse 测试通过 | US-2 |
| AC-3 | Fake adapter 对齐 query DTO | `GraphBrowseFake.LayoutData` 使用 query DTO | US-3 |
| AC-4 | 回归验证通过 | API graph、query、readmodel、API/agent 回归和 server build 通过 | 全部 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
