# 03 方案设计 — graph-explorer-api（P 级）

## 候选方案对比

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A（选定）：六个独立只读端点，薄 handler 透传既有 seam | 每个能力一个端点，handler 只做参数校验 / 钳位 / DTO 映射 | 契约清晰、零 seam 改动、单测便宜；端点数 +6 |
| B：一个通用 `POST /graph/explore` 复合端点 | 一个大 body 承载 neighbors/subgraph/paths 等模式字段 | 减少端点数，但契约含糊、校验复杂、限流与缓存粒度差，放弃 |
| C：前端直用 `POST /graph/query` 拼 Cypher | 零后端改动 | 把脆弱校验器当承重墙、200 行钳位不够、Cypher 泄漏到前端，放弃 |

## 最终方案（A）契约

统一前缀 `/api/v1/projects/:id/graph`，全部 GET、只读、走 authMiddleware + 项目归属校验。服务端硬钳位不信任入参。

1. `GET /graph/neighbors?ids=<eid,eid,...>&direction=both|in|out&types=CALLS,IMPORTS,...&limit_per_node=50`
   - seam：`SearchReader.Neighbors`；方向 / 类型过滤在 Service 层收敛（seam 返回后过滤或扩 adapter 参数，以改动最小为准）。
   - 钳位：ids ≤ 50 个；limit_per_node ≤ 100（默认 50）；响应带 `truncated` 标记。
   - 响应：`{nodes: GraphNode[], edges: GraphEdge[], truncated: bool}`。
2. `GET /graph/subgraph?ids=<eid,...>`
   - seam：`GraphBrowseReader.SubgraphByEntityIDs`（节点集 + 其间全部边）。
   - 钳位：ids ≤ 200。响应同上（无 truncated）。
3. `GET /graph/analysis/all-paths?from=<eid>&to=<eid>&max_depth=8&limit=20`
   - seam：`TraversalReader.FindAllPaths`。
   - 钳位：max_depth ≤ 10（默认 8）、limit ≤ 50（默认 20）。
   - 响应：`{paths: [{nodes, edge_types, depth}], truncated}`；命名与既有 call-path 对齐，挂 analysis 子路由。
4. `GET /graph/schema`
   - seam：`GraphSchemaReader.GraphSchema`。响应：`{labels: [{name,count}], relationship_types: [{name,count}], property_keys: [...]}`（count 如 seam 不带则由 statistics 数据补齐或省略，以 seam 现状为准，不扩查询）。
5. `GET /graph/statistics`
   - seam：`InsightReader.GraphStatistics`。响应：`{total_nodes, total_edges, nodes_by_type, edges_by_type, density, avg_degree}`。
6. `GET /graph/search?q=<keyword>&kind=<label|空>&limit=20`
   - seam：`EntitySearchReader.SearchEntities`（关键词），kind 空 = 跨类型。
   - 钳位：limit ≤ 50；q 最短 2 字符。
   - 响应：`{items: [{element_id, name, qualified_name, type, file, start_line}], total}`（形态对齐 catalog items）。

限流：`POST /graph/query` 挂 per-user 限流 **1 req/s、burst 3**（交互式 Console 足够，脚本滥用被挡），复用 `pkg/api/middleware/rate_limit.go` 既有实现，429 响应与 auth 限流一致。

## 实施切片（垂直切片）

1. 切片 1：schema + statistics（无参数、最薄）→ handler + Service 透传 + 单测 + curl。
2. 切片 2：search + neighbors（参数校验 / 钳位 / truncated）→ 同上。
3. 切片 3：subgraph + all-paths → 同上。
4. 切片 4：`/graph/query` 限流 + 回归（既有端点抽查）。

切片 1-3 规格明确、模式统一（照 analysis_handler 模板），**派 codex 实施**（双跑选优），Claude review + 验证；切片 4 涉及中间件接线，Claude 亲自。

## 接口 / 数据结构变更

- 纯新增六个 GET 端点 + 一处限流；无 DTO 破坏性变更、无 DB / Neo4j schema 变更、无配置新增。

## 兼容性

- 既有端点零改动；MCP / agent 走 seam 直调不受影响。
- 前端旧版本无感（新端点无人调用时零流量）。

## P 级四件套

- **风险评估**：高扇出 / 深路径查询打爆 Neo4j → 全部端点服务端硬钳位（上表）；Neo4j 查询超时沿用 client 既有 context 超时。限流误伤 → 只挂 `/graph/query` 一个端点，阈值宽松（1rps/burst3），交互场景无感。
- **回滚**：单 commit 粒度回滚 = `RegisterRoutes` 移除六行注册 + 限流一行；无状态、无迁移，`git revert` 即完全回滚。
- **灰度**：本产品单实例自部署，无多租灰度面；灰度等价物 = 端点先上线、前端任务 ② 后接入，中间窗口零流量观察日志。
- **监控观察点**：既有 Prometheus HTTP 指标按 path 维度观察六个新端点的 P99 延迟与 5xx；`/graph/query` 429 计数；Neo4j 慢查询日志抽查 all-paths / neighbors。

## 验证方案

- 单测：memstore fake 驱动六个 handler（参数钳位、truncated、错误路径）；`make test-unit`。
- 集成：live 栈 curl demo 项目逐端点比对数量与 Neo4j 实况自洽（如 statistics 的 total 与 catalog/summary 汇总一致）。
- 回归：`GET /graph`、catalog 三件、call-path 抽查响应不变。
- 限流：连发 >3 req/s 观察 429。
