# 方案设计

## 候选方案

### 方案 A：聚焦态完全不用 `relEdge`，始终画符号中心之间的平滑弧线

优点：视觉最稳定，端点最清楚。

缺点：跨模块长边会失去“沿道路走廊”的地图语义，可能遮挡更多背景。

### 方案 B：保留可读 `relEdge`，绕行明显时降级为平滑弧线

优点：兼顾地图语义和聚焦态清晰度；局部异常边能自动变直观。

缺点：需要定义一个启发式阈值。

### 方案 C：后端为 focus 单独输出一套符号中心路由

优点：数据层语义最明确。

缺点：改动面较大，需要重新设计 GeoJSON schema 和后端测试。本次问题集中在前端展示，不需要扩大到后端。

## 最终方案

采用方案 B。

前端 `edgeLine()` 仍先读取 `relGeom`，替换首尾为符号中心后计算：

- 折线总长度。
- 首尾直线距离。
- 绕行比例 `length / direct`。

当绕行比例过高时，说明该路由更像“道路走廊”而不是“聚焦关系线”，自动降级为 `bezierArc(a, b)`。

阈值先设为 `1.6`：

- `parseReadsAndWrites` 附近异常边的比例约 `1.85` 到 `2.66`，会降级。
- 跨文件较自然的路由比例约 `1.17`，仍可保留。

同时把 `focus-edge-arrow` 的 `symbol-spacing` 提高，避免同一条聚焦边上重复出现一串箭头。

## 实施切片

1. 在 `MapLibreView.tsx` 增加折线长度、绕行判断 helper。
2. 修改 `edgeLine()`：只保留可读路由，异常路由降级为平滑弧线。
3. 修改 `style.ts`：提高聚焦箭头 spacing。
4. 运行 TypeScript 和前端测试。
5. 部署 frontend，用真实页面点击 `parseReadsAndWrites` 验证截图症状消失。

## 兼容性

- 不改 API。
- 不改 GeoJSON 字段。
- 不影响底层 `road-bundle-*` 常显路网。
- 不影响详情面板关系列表。

## 回滚方案

回滚 `MapLibreView.tsx` 和 `style.ts` 的本次改动即可。

## 验证方案

- `cd web/app && npx tsc --noEmit`
- `make test-frontend`
- `docker compose -f deployments/docker-compose.yml up -d --build frontend`
- Puppeteer 打开 live 图谱，定位并点击 `parseReadsAndWrites`，截图验证聚焦线。
