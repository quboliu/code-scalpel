# 现状分析

## 当前实现位置

- 前端地图页：`web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`
- 前端 MapLibre 图层：`web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`
- 信息框：`web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/GraphInfoPanel.tsx`
- 后端 GeoJSON：`pkg/api/graph/map_geojson.go`
- 后端路由段累加：`pkg/api/graph/map_router.go`

## 关键路径

1. 前端加载 `/projects/:id/graph/map/geojson`。
2. `buildGraphIndex(data)` 扫描 GeoJSON，建立 `symbol` 位置、`relEdge` 邻接表和 `relGeom` 几何索引。
3. 点击 symbol 后，`focusSymbol()` 读取 `relEdge`，在独立 `FOCUS_SOURCE` 中注入新的 LineString feature。
4. `style.ts` 的 `focus-edge-line` / `focus-edge-arrow` 渲染这套独立 focus 几何。
5. 常显路网由主 source 中的 `road-bundle-intra`、`road-bundle-cross`、`road-highway/street/local` 等图层渲染。
6. 信息框由 `GraphInfoPanel` 读取 `buildGraphInfoIndex()` 得到的 symbol/file/package/relationship 数据。

## 已知问题

- 点击态关系线和常显路网是两套 source/layer：`FOCUS_SOURCE` 独立于主 `SOURCE_ID`。
- `bundle` feature 是常显路网段，但仅有 `kind/scope/flow/widthTier/domRel/dir/stub`，没有稳定公开的 `segmentId` 属性。
- `relEdge` feature 有 `source/target/relType/scope` 和整条几何，但没有它经过的 `segmentIds`。
- 前端默认左键只给函数/方法画 `CALLS`，和 ADR 0024 的「一跳语义道路默认包含所有一跳语义边」不一致。
- 背景压暗会把常显路网整体压暗；若改为路网高亮，需要新增专门高亮层覆盖在常显路网上。
- 实测发现文件内 router 的 RoadSegment 从路由列/房间边缘开始，不从真实符号中心开始。高缩放点击徽章时，`segmentIds` 与 `bundle` 能对上，但最近 RoadSegment 可能已经在视口外，造成「点被选中但路不亮」。

## 可复用基础

- `map_router.go` 已经把每条路由折线累加成 `latticeSeg`，并用 `segID(k)` 生成确定性段 ID。
- `buildBundleFeatures()` 已经把 `latticeSeg` emit 成 `bundle` feature，是 RoadSegment 的雏形。
- `relEdge` 在生成时能拿到完整 `pts`，可以同步计算对应 segment ID 序列。
- 前端已构建全量 `relEdge` 邻接索引，适合在当前切片内派生一跳 RelationshipPath。

## 上下游影响

- 后端补充 GeoJSON 属性属于向后兼容扩展；旧前端会忽略新字段。
- 前端删除 focus 线产品行为后，相关脚本若仍查询 `focus-edge-line` 需要同步调整或后续清理。
- 信息框目前已有内聚性指标与关系列表，本切片应保持不退化。
