# 05 交付总结与闭环

## 需求分析摘要

本任务把 Cards Knowledge 视图从“只能使用本地投影图”推进为“可优先使用 UA 原生 Knowledge Graph，缺失时稳定回退投影图”。同时解决真实浏览器下盲探不存在 endpoint 会产生 404 console error 的问题。

## 现状分析摘要

调研确认当前没有现成 `/projects/{id}/graph/knowledge` 或 `/graph/cards/knowledge` 后端路由；已有 UA graph 类型、guard、adapter 和 ReactFlow Knowledge 画布，但 adapter 尚未接入页面加载链路。

## 设计方案摘要

新增前端 optional source helper 作为唯一数据源边界；新增后端 `GET /api/v1/projects/:id/graph/knowledge` 占位端点，当前无原生产物时返回 204；页面并行加载 map/geojson 与 optional knowledge，Knowledge 视图优先原生图，否则回退投影图。

## 实施内容

- 新增 `cardsUaKnowledgeApi.ts`，集中处理 endpoint、auth、JSON、adapter、diagnostics 与 warning issue 转换。
- `CardsGraphPage` 并行加载 optional UA Knowledge Graph，并把结果传入 `CardsGraphView`。
- `CardsGraphView` 支持 `nativeKnowledgeGraph` 和 `knowledgeSourceIssues`，原生图优先。
- 新增后端 `GetCardsUaKnowledgeGraph` 只读端点，当前返回 204 并复用项目读取鉴权。
- 新增前端 source API 测试、parity smoke 原生图优先测试、后端 204/403 测试。

## 验证结果

- 前端目标 Vitest、TypeScript、lint 均通过。
- 后端 `go test ./pkg/api/graph` 通过。
- 前端和后端均已部署。
- 真实 3000 浏览器验证通过：Knowledge 画布渲染 1984 节点 / 4733 边，warning=false，console error=0。

## 交付总结与闭环结论

本任务已闭环。Cards Knowledge 视图现在具备原生 UA Knowledge Graph 的加载入口和稳定回退机制；当前生产环境没有原生产物时由后端 204 明确表达“暂无内容”，不会污染浏览器 console。后续可以在同一路由接入真实 UA Knowledge Graph producer，并继续做原生 knowledge node 的 NodeInfo 展示。
