# 现状分析

## 症状

截图中点击 `parseReadsAndWrites` 后：

- 橙色关系线出现多段折返，视觉上不像从当前函数连到关联函数。
- 多个白边三角箭头重复出现在同一批线段上，像“漂浮的箭头”。
- 部分线穿过选中符号附近，造成当前点和关联点关系不清楚。

## 当前实现位置

- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`
  - `edgeLine()` 从 `index.relGeom` 取后端 `relEdge` 路由折线。
  - 取到路由后只替换首尾点为符号徽章中心，中间点保持原路由。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`
  - `focus-edge-arrow` 使用 `symbol-placement: line`。
  - `symbol-spacing: 118`，长线或多段线会重复放置箭头。
- `pkg/api/graph/map_geojson.go`
  - `relEdge` 的楼内边来自 `fileRouter.route()`，它服务于文件内路网和 bundling。

## 一手证据

从 live `/graph/map/geojson` 抽取 `parseReadsAndWrites` 相关数据：

- `parseReadsAndWrites` 符号中心：`[-2.6007706, 0.6729403]`
- `parseWriteTargets` 符号中心：`[-2.5961324, 0.6541732]`
- 两者之间的 `CALLS` relEdge 原始几何：
  - 首点：`[-2.6108256, 0.6458011]`
  - 中间点：`[-2.6108256, 0.6741703]`
  - 尾点：`[-2.6108256, 0.6813124]`

这些点不是符号中心，而是文件内路由器生成的房间出口/走廊点。前端把首尾替换成符号中心后，中间走廊点仍保留，因此短距离关系会变成绕行折线。

同一符号的其他关系边路由长度与直线距离比例约为 `1.85` 到 `2.66`，说明这些路由适合全局道路展示，但不适合作为点击后的精确关系说明线。

## 根因

根因是聚焦态复用了“路网/bundling 路由”的几何。这个几何的目标是让全局道路共享走廊，而不是让某条符号关系线最短、最直观。前端只替换首尾点，没有重新计算中间折线，导致局部关系线出现绕行和折返。

箭头异常的根因是 `focus-edge-arrow` 沿线重复放置，`symbol-spacing` 太小，长折线或多条线叠加时会出现多个三角箭头。

## 影响上下游

- 关系数据本身正确，不是 Neo4j 边错。
- 后端全局路网可保留。
- 修复应集中在前端聚焦态渲染。
