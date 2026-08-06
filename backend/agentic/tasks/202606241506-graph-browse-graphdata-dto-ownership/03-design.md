# 03 方案设计

## 文档信息

- Task ID: 202606241506-graph-browse-graphdata-dto-ownership
- 需求标题: 收口 GraphBrowse GraphData DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- 让 GraphBrowse 的基础 graph data seam 使用 query-owned DTO。
- 保持 project graph response 与 QA graph enrichment 行为不变。
- 将 Neo4j `GraphData` 知识集中在 Neo4j adapter mapping 层。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只迁移 `ProjectGraph/Subgraph*` 三条 GraphData 方法 | 风险可控；复用上一轮 query GraphData；可独立验证 QA graph 行为 | GraphBrowse interface 暂时仍有 package/layout Neo4j DTO | 是 |
| B | 一次性迁移整个 GraphBrowseReader | 一步完成整个 browse seam | package/layout DTO 多，影响面大，难以小步验证 | 否 |
| C | 修改全局 `GraphResponse` 去掉 `neo4j.Edge` | 更彻底 | 会牵动 DomainGraph/CodeGraph/GraphBrowse 全局响应，超出本轮 | 否 |

## 3. 最终方案

### 3.1 方案说明

- `GraphBrowseReader.ProjectGraph`、`SubgraphByEntityIDs`、`SubgraphByNames` 返回 `*query.GraphData`。
- Neo4j adapter 调用 client 后通过通用 `mapGraphData` 映射到 query DTO。
- GraphBrowseFake 的 project/subgraph maps 使用 `*query.GraphData`。
- API graph 使用 `graphNodesFromQuery`、`graphEdgesFromQuery`、`layoutVersionFromQueryNodes` 转回现有 public response。
- unified QA `subgraphFetcher` 改为返回 `*query.GraphData`。

### 3.2 选择理由

- 基础 GraphData 已经是真实 seam：production adapter 与 fake adapter 都用同一 interface。
- QA graph enrichment 是主要行为风险，单独迁移并验证比混入 package/layout 更清晰。
- 保留 public response shape，降低前端和其他 builder 的兼容性风险。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | GraphBrowseReader GraphData 方法签名迁移 | AFK | — | US-1 | `go test ./pkg/graph/query/...` |
| S-2 | API graph 与 QA panels 转换迁移 | AFK | S-1 | US-2 | `go test ./pkg/api/graph` |
| S-3 | fake fixture 与测试迁移 | AFK | S-1 | US-3 | memstore / API graph 测试 |
| S-4 | 回归验证与闭环 | AFK | S-1~S-3 | 全部 | API/agent 回归、server build、diff check |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | GraphBrowseReader 三条 GraphData 方法返回 query DTO | 收口基础 graph browse seam |
| 代码（adapter） | Neo4j browse adapter 增加 mapping | Neo4j DTO 不再穿透这些方法 |
| 代码（API） | ProjectGraph / QA enrichment 使用 query DTO conversion | public response 不变 |
| 代码（测试） | GraphBrowseFake 和 QA panel fixture 迁移 | 防止行为退化 |
| 接口 | HTTP/SSE shape 不变 | 仅 Go 内部 interface 变化 |
| 配置 | 无 | 无配置变化 |
| 部署 | 无 | 无部署脚本变化 |
| 文档 | 任务闭环文档 | 记录分析、设计、验证和交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无 HTTP 路径变化。
- 请求: 无变化。
- 响应: 无 JSON 变化。
- 兼容性: Go 内部 `GraphBrowseReader` 的三条基础 graph 方法返回类型变化。

### 6.2 数据结构变更

- 复用 query-owned `GraphData / GraphNode / GraphEdge`。
- 不新增数据库或 JSON schema。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: HTTP/SSE 数据字段保持兼容。
- 前端兼容: project graph 和 QA graph panel payload 不变。
- 数据兼容: 无数据迁移。
- 部署兼容: 无部署变化。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| subgraph fetcher 类型迁移不完整 | QA panel 缺边或测试失败 | 迁移 `unified_qa` / `unified_qa_panels` 和测试 | API graph 测试 |
| layout_version 丢失 | project graph layout version 为空 | 保留 conversion helper 并跑 graph browse readmodel 测试 | `GraphResponse.LayoutVersion` |
| GraphBrowse interface 仍有 Neo4j DTO | 误以为整个 browse seam 完成 | 交付文档明确本轮只完成 GraphData 子集 | 后续 static search |

## 9. 回滚方案

### 9.1 回滚条件

- project graph 或 QA graph panel 测试出现不可接受退化。
- 编译发现 GraphBrowse consumers 无法以小范围方式迁移。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 重新运行 API graph 和 query 测试。
3. 若已部署，回退到上一镜像或上一 commit。

### 9.3 回滚影响

- 只影响内部 Go DTO ownership，不涉及数据或配置。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`

### 10.3 冒烟验证

- 本轮不启动服务；通过 API graph 测试覆盖 project graph、legacy QA graph enrichment 和 unified QA graph panel。

### 10.4 监控观察点

- 无新增运行时监控。后续人工冒烟可观察 `/graph` response 与 QA graph panel nodes/edges。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 GraphBrowse 的基础 GraphData 方法。
- 需补充事项: 后续继续迁移 LayoutCommunities 和 PackageGraph/PackageStructure DTO。
