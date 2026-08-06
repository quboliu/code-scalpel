# 02 现状分析 — graph-explorer-api

## 架构座标

图谱读路径为 CQRS seam 架构：HTTP handler（`pkg/api/graph/`）→ `graph.Service` → `pkg/graph/query/*.go` 的 Reader 接口 → 生产实现 `pkg/graph/query/neo4jstore/*_adapter.go`（Neo4j）/ 测试实现 `memstore/*_fake.go`。Neo4j 是唯一图真相源。

## 六项能力的现状（全部「已有 seam、无 REST」）

| 能力 | seam 接口 | Neo4j 实现 | 现有消费方 |
| --- | --- | --- | --- |
| 邻居展开 | `query.SearchReader.Neighbors(entityIDs)`（`pkg/graph/query/search.go:46`） | 有 | 仅 RAG retriever |
| 按 ID 集取子图 | `GraphBrowseReader.SubgraphByEntityIDs`（`pkg/graph/query/graph_browse.go:9`；Neo4j 实现 `client.go:1984`） | 有 | QA 内部抽子图 |
| 全路径 | `query.TraversalReader.FindAllPaths(from,to,maxDepth,limit)`（`pkg/graph/query/traversal.go:28`） | 有 | agent 工具 `FindAllPathsTool`（`pkg/agent/tools/graph_advanced.go:79`）+ MCP |
| schema 内省 | `query.GraphSchemaReader.GraphSchema`（`pkg/graph/query/schema.go:6`） | 有 | 仅 RAG pipeline（LLM 生成 Cypher 用） |
| 图统计 | `query.InsightReader.GraphStatistics`（`pkg/graph/query/insight.go:99`） | 有 | 仅 agent `GraphStatisticsTool` |
| 实体搜索 | `query.EntitySearchReader.SearchEntities(keyword,kind,limit)`（`pkg/graph/query/entity_search.go:6`）；另有 `SearchReader.FulltextSearch/VectorSearch` | 有 | 仅 agent / RAG |

## 路由与限流现状

- 路由注册：`pkg/api/graph/handler.go:702-781`（`RegisterRoutes`），前缀 `/api/v1/projects/:id/graph`，仅挂 authMiddleware。
- **graph 路由零限流**（`pkg/api/router.go:293` 只传 auth）；限流器存在于 `pkg/api/middleware/rate_limit.go`，现只用于 auth（0.5rps）/ observability（0.2rps）/ cody（0.2rps）。
- `POST /graph/query`（`handler.go:328`）→ `Service.ExecuteQuery` → `query.RawReader` → `client.ExecuteCypherQuery`（`client.go:2209`）：只读校验 `ValidateReadOnlyCypher`（`client.go:1965`，朴素子串匹配，已知脆弱）、maxRows 硬上限 200、强制 `$projectId` 注入。

## 相邻既有端点（对齐参照）

- `GET /graph/catalog/entity/:elementId/relations`：现成的 1 跳全类型邻居（但无方向 / 类型 / 数量控制），DTO 形态可参照。
- `GET /graph/analysis/call-path`：仅最短路（CALLS，max_depth 默认 15），all-paths 的命名与参数应与其对齐（`from` / `to` / `max_depth`）。
- DTO 全集在 `pkg/api/graph/dto.go`；节点边形态 `GraphNode` / `GraphEdge`（带 `layout_x/layout_y/community_id`）。
- analysis 子路由注册模式见 `handler.go:732-773`（`analysis_handler.go`），新端点照此模式挂。

## 前端消费现状（任务 ② 的对接面）

v1 前端 `src/lib/api.ts` 的 `api.graph.*`（2383-2576 行）已封装约 40 个端点，但 graph 路由页面只消费 5 个。本任务六件套上线后，任务 ② 在 `api.graph` 追加六个方法即可。

## 已知问题 / 债

- `ValidateReadOnlyCypher` 子串匹配误伤（属性名含 SET/CREATE 子串会被拒）、裸 `CALL` 过程未封 —— 本任务不修改该校验器（非目标），仅以限流降低暴露面；根治留后续任务。
- graph 路由整体无限流，QA / explain / map-insight 等 LLM 端点同样裸奔 —— 本任务只给 `/graph/query` 挂限流（探索器直接相关），其余留观察。

## 上下游影响

- 上游：无（纯新增 + 限流）。
- 下游：MCP / agent 工具走的是 seam 层直调，不经 REST，不受影响。既有 REST 端点零改动。
