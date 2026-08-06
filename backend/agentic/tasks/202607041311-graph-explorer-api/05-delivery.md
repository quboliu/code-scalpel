# 05 交付总结 — graph-explorer-api

## 变更说明

新增六个只读 GET 端点（`/api/v1/projects/:id/graph` 前缀）：`schema`、`statistics`、`search`、`neighbors`、`subgraph`、`analysis/all-paths`；`POST /graph/query` 裸 Cypher 逃生舱挂按用户限流（`graph_query` scope，1 rps / burst 3，超限 429）。零写操作、零既有端点改动、零 DB / Neo4j schema 变更。

## 关键决策（含对 codex 初版的两处否决）

1. **探索器 API 统一 elementId 命名空间**。catalog / search / subgraph 本就返回 elementId；codex 初版为兼容双命名空间改了 RAG 共享的 `GetNeighborEntities` Cypher（`n.id = eid OR elementId(n) = eid`），会破坏索引命中且污染热路径——**已否决还原**。正解：`GraphBrowseReader`（本就说 elementId 话的 seam）增补 `NeighborsByElementID` 与 `ResolveElementIDs`（elementId seek，不退化全标签扫描）。
2. **all-paths 增加解析桥**。`TraversalReader.FindAllPaths` 只认 property id / qualified_name；codex 初版直传 elementId 会静默返回空（单测 fake 不区分 ID 空间所以全绿——「代码能跑 ≠ 症状级正确」的又一例证）。正解：service 层先 `ResolveElementIDs`，未解析项透传原值（Console / 模板用户可用 qualified_name）。
3. **探索器响应瘦身**：explorer 专用节点映射剥离 `embedding`（RAG 层资产，不进画布 payload）；空边集恒为 `[]` 不为 `null`。
4. **SearchEntities kind 根因修**（live 实证 9006 节点 0 个有 `kind` 属性）：kind 字段与过滤改走 label coalesce，agent 工具同受益。
5. schema seam 现返回文本，API 层仅解析不扩查询；statistics 派生 density / avg_degree。

## 验证结果

见 `04-verification.md`：单测全绿 + live 部署后六端点真实数据验证 + 限流并发复验 + 回归抽查，全部通过。

## 分工记录

codex 实施切片 1-3 初版（handler/DTO/单测样板）；Claude review 后否决其两处关键设计并亲自重写（命名空间统一、解析桥、瘦身、共享 Cypher 根因修）、亲自实施切片 4（限流）与部署验证。

## 闭环结论

**已闭环**。六端点 + 限流已部署在 live 栈（feat/studio-nodes 部署线）并通过症状级验证；前端对接说明：探索器一律使用 element_id；statistics 的 nodes_by_type 需前端过滤基类 `Entity`；observability 之外 graph 路由仍无全局限流（QA / explain / map-insight 后续视情况补）。
