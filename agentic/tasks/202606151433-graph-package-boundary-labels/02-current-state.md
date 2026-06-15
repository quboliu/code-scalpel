# 02 现状分析

## 当前实现位置

主路由 `/codesets/[id]/graph` 默认进入 MapLibre 实现：

- 前端页面：`web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`
- MapLibre 视图：`web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`
- Layer 样式：`web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`
- GeoJSON API：`pkg/api/graph/map_geojson.go`
- territory 计算：`pkg/api/graph/map_territory.go`

## 关键路径

1. 前端请求 `/projects/:id/graph/map/geojson`。
2. 后端 `GetMapGeoJSON` 读取固化 layout、symbols、relations、membership。
3. `buildMapGeoJSON` 调用 `arrangeBuildings` 和 `computeTerritories` 生成包级 territory 与文件级 territory。
4. 包级 territory 输出为 `kind=district`，由前端 `district-fill` 和 `district-outline` 绘制。
5. 文件级 territory 输出为 `kind=building`，由前端 `building-fill` 和 `building-outline` 绘制。
6. 文件 label 输出为 `kind=buildingLabel` point，前端 `building-label` symbol layer 用 `label-chip` SDF 图标和文件名绘制。

## 当前问题

### 包边界与文件边界层级不够稳

当前 `district-outline` 线宽为 `interpZoom(wz, 1.2, wz + 5, 3.0)`，`building-outline` 线宽为 `interpZoom(zBuilding, 1.2, zBuilding + 5, 3.8)`。由于 `zBuilding = wz + 2`，在中高 zoom 时文件边界可能接近甚至超过包边界，违背“包边界应更粗”的要求。

### 文件 label 不是严格贴边

后端用 `ringTopAnchor` 生成 label 点。该函数从 bbox 顶部中线往内部扫描，返回第一个落在环内的点。前端 `building-label` 使用 `icon-anchor: top`、`text-anchor: top`。这使 label 更像落在色块内部的上方位置，不保证小框边缘紧贴真实多边形边界。

### 文件 label 高 zoom 会消失

已在任务 `202606151428-graph-label-visibility-verify` 实测确认：

- `building-label` layer 配置 `minzoom: 8`、`maxzoom: 9.5`
- `c.go` 在 zoom `8.8` 可见
- 同一位置 zoom `10.5` 后渲染结果为 `0`

直接原因是 `building-label` 配置了 `maxzoom: zSym + 1.5`。

## 上下游影响

- 后端 label 点位置变化会影响所有项目的 `buildingLabel` 坐标，但不改变 API shape。
- 前端 layer 样式变化影响 MapLibre 渲染，不影响 React 页面路由。
- 去掉 label maxzoom 后，symbol layer 和 label layer 会在深 zoom 同时存在，需通过 MapLibre collision 与 sort-key 承受短期重叠风险。

## 已知测试

- `pkg/api/graph/map_geojson_test.go` 覆盖 GeoJSON contract、territory、路网等。
- 前端测试入口是 `make test-frontend`。
- 真实页面验证应使用 `.agents/skills/frontend-verify/verify.cjs`。
