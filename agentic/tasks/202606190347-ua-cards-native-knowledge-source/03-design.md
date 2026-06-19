# 03 方案设计

## 候选方案

### 方案 A: 在 `CardsGraphPage` 内直接 fetch 和转换

- 优点: 改动少。
- 缺点: 页面组件继续变胖，错误处理和 endpoint 候选路径散落，不利于后续接 DomainGraph。

### 方案 B: 新增独立 source helper，页面只编排结果

- 优点: API、guard、adapter、fallback 语义集中；后续可扩展 DomainGraph / Diff / Export 原生数据源。
- 缺点: 多一个小模块和测试。

## 最终方案

采用方案 B。

## 设计细节

1. 新增 `cardsKnowledgeSourceApi.ts`
   - 复用 `resolveApiBase` 和 auth header 逻辑。
   - 封装可选 UA Knowledge Graph 请求。
   - 404 / 204 返回 `missing`，不抛出页面级错误。
   - 非 2xx 返回 `request_error` diagnostics。
   - JSON 解析失败或 guard 不通过返回 `invalid` diagnostics。
   - adapter diagnostics 原样透出。

2. 新增后端 204 占位端点
   - 新增 `GET /api/v1/projects/:id/graph/knowledge`。
   - 复用现有项目读取权限。
   - 当前没有 producer 时返回 `204 No Content`。
   - 后续真实 UA Knowledge Graph producer 可在同一路由返回 `200` 和 graph JSON。
   - 不使用 404 表达“尚无内容”，避免浏览器 console error。

3. 修改 `CardsGraphPage.tsx`
   - map geojson 仍是主链路。
   - 与 map 加载并行尝试 knowledge source。
   - map 成功后构建 `CardsGraphModel`。
   - knowledge 成功时把 `CardsKnowledgeGraph` 传给 `CardsGraphView`。
   - knowledge 失败时不阻塞页面。

4. 修改 `CardsGraphView.tsx`
   - 新增可选 `nativeKnowledgeGraph?: CardsKnowledgeGraph | null`。
   - 新增可选 `knowledgeSourceIssues?: CardsGraphIssue[]`。
   - Knowledge 图选择逻辑:
     - 有原生 graph 且 nodes 非空: 使用原生 graph。
     - 否则: 使用 `buildCardsKnowledgeGraph(model)` 投影图。

5. 测试
   - source helper: 成功、404 fallback、204 fallback、非法 graph fallback。
   - view: 传入 native graph 时优先渲染 native graph。
   - 后端 endpoint: 有权限项目返回 204，无权限返回 403。
   - 回归: Cards parity smoke、Knowledge ReactFlow 测试、adapter 测试。

## 实施切片

1. 调研现有后端接口和 artifact 约定。
2. 新增 source helper 与单测。
3. 新增后端 204 占位端点与测试。
4. 接入 page/view 数据流。
5. 更新相关测试。
6. typecheck、lint、目标测试、部署 3000、真实浏览器验证。

## 兼容性

- 兼容当前没有原生 endpoint 的生产环境。
- 兼容当前没有原生 graph 产物的生产环境：后端 204，前端回退。
- 兼容现有 map/geojson 结构图入口。
- 不改变 `/graph?view=cards` 的 URL 语义。

## 回滚

- revert 本任务 commit 即可回到投影 Knowledge 图与原有后端路由集。

## 高风险改动附加说明

- 风险评估: 本任务新增一个只读公共 API endpoint，但当前只返回 204，不读取或修改业务数据；鉴权复用项目读取权限。
- 回滚方案: revert 本任务 commit，前端回到纯投影 Knowledge 图。
- 灰度建议: 先观察 `/graph/knowledge` 请求状态分布，当前期望为 204。
- 监控观察点: `/graph/knowledge` 5xx、403/404 比例、前端 `knowledge-source` warning 数量、Cards 页面 console error。

## 验证方案

- `npx vitest run` 覆盖 source helper、adapter、Knowledge canvas、Cards smoke。
- `npx tsc --noEmit`。
- `npm run lint`。
- `scripts/deploy-frontend-cached.sh`。
- 真实 3000 页面 Knowledge 视图冒烟，确认无 console error。
