# 03 方案设计

## 文档信息

- Task ID: 202606241515-graph-browse-layout-dto-ownership
- 需求标题: 收口 GraphBrowse LayoutCommunities DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- 让 `LayoutCommunities` readmodel seam 使用 query-owned DTO。
- 保持 L1 deterministic-map community response 行为不变。
- 将 Neo4j layout DTO 知识集中在 adapter mapping 层。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 仅迁移 `LayoutCommunities` DTO | 范围小；可独立验证；不影响 package graph | GraphBrowseReader 仍有 package DTO 残留 | 是 |
| B | 同时迁移 PackageGraph/PackageStructure | 更快完成整个 GraphBrowse seam | DTO 多、测试面更大，不适合与 layout 混在一个提交 | 否 |
| C | 改 HTTP `LayoutCommunitiesResponse` 直接使用 query DTO | 少一层转换 | 可能改变 public JSON 注释/语义，且与现有 response DTO 分层不一致 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 `pkg/graph/query/graph_browse.go` 定义 `LayoutCommunitiesData`、`LayoutCommunityData`、`LayoutCommunityEdgeData`。
- `GraphBrowseReader.LayoutCommunities` 返回 `*query.LayoutCommunitiesData`。
- `GraphBrowseAdapter.LayoutCommunities` 调用 Neo4j client 后映射到 query DTO。
- `GraphBrowseFake.LayoutData` 改用 query DTO。
- API service 继续输出既有 `LayoutCommunitiesResponse`。

### 3.2 选择理由

- 这是一个真实 seam：production adapter 与 fake adapter 都跨过同一个 interface。
- LayoutCommunities DTO 独立、字段少，适合小步收口。
- 不动 public response，降低前端兼容风险。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | query LayoutCommunities DTO 与 interface 签名 | AFK | — | US-1 | `go test ./pkg/graph/query/...` |
| S-2 | adapter/fake mapping 迁移 | AFK | S-1 | US-1, US-3 | adapter/fake 单测 |
| S-3 | API service response 转换迁移 | AFK | S-1 | US-2 | `go test ./pkg/api/graph` |
| S-4 | 回归验证与闭环 | AFK | S-1~S-3 | 全部 | API/agent 回归、server build、diff check |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | `GraphBrowseReader.LayoutCommunities` 返回 query DTO | 收口 layout seam |
| 代码（adapter） | Neo4j adapter 增加 layout DTO mapping | storage DTO 不再穿透 |
| 代码（fake/test） | GraphBrowseFake layout fixture 使用 query DTO | fake 与 seam 对齐 |
| 接口 | HTTP response 不变 | 仅 Go 内部 interface 变化 |
| 配置 | 无 | 无配置变化 |
| 部署 | 无 | 无部署脚本变化 |
| 文档 | 任务闭环文档 | 记录分析、设计、验证和交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无 HTTP 路径变化。
- 请求: 无变化。
- 响应: 无 JSON 变化。
- 兼容性: Go 内部 `GraphBrowseReader.LayoutCommunities` 返回类型变化。

### 6.2 数据结构变更

- 新增 query-owned layout DTO：
  - `LayoutCommunitiesData`
  - `LayoutCommunityData`
  - `LayoutCommunityEdgeData`

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: HTTP JSON 不变。
- 前端兼容: graph map layout community payload 不变。
- 数据兼容: 无数据迁移。
- 部署兼容: 无部署变化。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| mapping 漏字段 | community 指标丢失 | 新增 mapping 单测 | `pkg/graph/query/neo4jstore` 测试 |
| API response 转换错误 | graph map L1 视图异常 | API graph readmodel 测试 | `LayoutCommunitiesResponse` |
| package DTO 误伤 | 变更范围变大 | 本轮不修改 package methods 签名 | static search |

## 9. 回滚方案

### 9.1 回滚条件

- LayoutCommunities API 测试出现不可接受退化。
- adapter mapping 丢字段。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 重新运行 API graph 和 query adapter 测试。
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

- 本轮不启动服务；通过 API graph 测试覆盖 layout communities response。

### 10.4 监控观察点

- 无新增运行时监控。后续人工冒烟可观察 `/graph/layout/communities` 的 layout version、communities 和 community_edges。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 GraphBrowse 的 LayoutCommunities DTO。
- 需补充事项: 后续继续迁移 PackageGraph 和 PackageStructure。
