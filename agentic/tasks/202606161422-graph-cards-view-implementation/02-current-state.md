# 02 现状分析

## 文档信息

- Task ID: 202606161422-graph-cards-view-implementation
- 需求标题: 实现 UA 风格 cards graph 视图首条可演示切片
- 日期: 2026-06-16
- 负责人: Codex

## 1. 当前实现位置

- `/codesets/[id]/graph/page.tsx` 是 graph 主入口 dispatcher。
- 当前 dispatcher 默认渲染 MapLibre 视图。
- `engine=rf` 渲染 `_v2/V2GraphPage`，`engine=g6` 渲染 legacy。
- `/codesets/[id]/graph/map/page.tsx` 直接渲染 MapLibre。
- `_v2` 已有 React Flow 相关组件和 graph API 使用经验，但不是正式 cards 视图。

## 2. 当前数据能力

- `api.graph.get(projectId, limit)` 提供 nodes/edges。
- `api.graph.communities(projectId)` 提供已有 layout community 信息。
- `api.graph.fileGraph`、`api.graph.mapInsight` 和分析接口可供后续信息框复用。
- MapLibre GeoJSON API 提供地图地块/文件/符号/关系事实，并且当前比 graph nodes 更稳定地携带 `fileId`、`packageId`、`islandCount`、`spread` 等 cards 首屏需要的数据。
- 现有 graph nodes/edges 在部分数据集上缺少稳定 `file_path`，不适合作为 cards 首版的唯一事实源。

## 3. 关键约束

- `view=cards` 是正式视图参数。
- `_v2` 内部已有 `view=layer` 历史语义，不能直接复用为 cards 内部分组。
- 现有 MapLibre 视图必须保持缺省。
- cards 首版要可演示，但不能引入和 ADR 0026/0027 冲突的第二套关系解释。

## 4. 可复用模块

- API client 中 graph 相关调用。
- `_v2` 中 node 类型转换、package derive、React Flow 使用方式。
- 现有 UI 基础组件、图标、按钮、徽章和 panel 风格。
- `GraphInfoPanel` 的深度阅读方向可在后续切片复用。

## 5. 结论

首版实现应避免大规模迁移旧 `_v2`，而是新增专门的 cards view model、projection 和 renderer；模型主输入改为 MapLibre GeoJSON，路由层只做明确分发，降低对现有 map 的风险。

## 6. 追加反馈现状

- `CardsGraphView` 当前只在 toolbar 按钮里调用 `setZoom`，viewport 没有 `onWheel` 处理；滚轮事件只触发浏览器默认滚动，不会改变 cards zoom。
- `cardsProjection` 当前使用 `packageMetrics` 和 `centerOutSlots`，本质是按 package/file 排序后的规则网格；它没有消费 `district` / `building` geometry，因此没有体现地图预计算坐标、包分散、文件位置或关系结构。
- GeoJSON 的 `building` feature 已包含每个文件的 Polygon/MultiPolygon，`district` 已包含包岛 Polygon；前端可以直接从这些 geometry 计算 anchor / bbox，作为 cards 视图的真实布局输入。
- 右侧 `InfoPanel` 当前固定占据 `318px`，在布局未稳定前削弱主画布空间，也让用户先看到一个价值不足的信息区域。
- package island 当前以大面积半透明矩形渲染，包 bbox 大量重叠时会形成强干扰背景，不利于判断卡片布局。
- geometry-based projection 直接使用原地图中的 file anchor 做全局布局，又把 package island 画成 merged bbox；当一个 package 在原地图中分散或 package bbox 彼此覆盖时，cards 视图里 package 不再像一级容器，视觉上退化成全局散落的文件卡片。

## 7. 根因结论

追加反馈的根因不是边框颜色不够深，而是 cards 视图把 map 视图的“碎片色块/全局坐标”直接投射成卡片；这种方式适合还原地形，不适合让用户在 cards UI 中先读 package 归属。cards 视图需要自己的 View Projection：保留 package 的预计算锚点作为一级位置语义，但 package 内部必须重新组织文件卡片，且 package 容器之间必须先做无重叠排布。

## 8. GeoJSON 400 诊断

- 对 dogfood UUID `971fb8c1-fad7-4a8a-b181-33132db7f064` 直连 `/api/v1/projects/{id}/graph/map/geojson` 返回 `200 OK`，说明地图事实源存在。
- 后端 `GetMapGeoJSONHandler` 只有在 `uuid.Parse(c.Param("id"))` 失败时返回 `400 Bad Request`，响应体为 `{"error":"Invalid project ID"}`；布局缺失走 `404`，非 400。
- 复现非法 `/codesets/%5Bxx%5D/graph?view=cards` 时，后端返回 `400 Invalid project ID`。
- 前端 `fetchMapGeoJSON` 原实现没有读取错误响应体，只抛 `geojson 请求失败：400`；`CardsGraphPage` 又统一显示 `Cards Graph is not ready`，导致用户无法判断是 URL/projectId 错误还是布局未生成。

## 9. Mac 触控板缩放诊断

- 复现脚本在真实 3002 cards 页面连续发送 80 次 `deltaY=-1`，缩放仍为 `28% -> 28%`，说明细粒度触控板 delta 被吞掉。
- 当前 `CardsGraphView` 在 wheel 路径中执行 `roundZoom(clamp(zoom * factor, ...))`；在 `zoom=0.28` 时，单次 `deltaY=-1` 只会得到约 `0.280336`，两位小数舍入后仍是 `0.28`，因此没有任何视觉变化。
- 当前缩放状态放在 React state 中，每次有效 wheel 都会触发 `CardsGraphView` 重渲染，并重新遍历渲染 483 张 file card 和 93 个 package island；这与 MapLibre 的 canvas camera 模型差距很大。
- 当前滚动锚点通过 `setZoom` 后的 `requestAnimationFrame` 调整 `scrollLeft/scrollTop`，但 zoom、scroll extent 和 transform 不属于同一个高精度 camera 状态，触控板连续小步输入时会丢增量。
