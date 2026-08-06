# 02 现状分析

## 符号徽章发射（后端）
`pkg/api/graph/map_geojson.go::buildRooms`：每文件 `arrangeSymbols` 产 `sl.leaf` 种子矩形（treemap，面积∝LOC），
叶子符号与容器符号各发一个 `kind:"symbol"` 的 Point 要素，props = kind/symbolId/fileId/name/symbolKind/loc，
容器另带 isContainer/memberCount。**无 per-file 尺寸信号**。

## 符号尺寸（前端 style.ts `symbol` 层）
`icon-size` 按 `['get','loc']` 双重插值（zoom × loc）→ 大小随 LOC 变、随类型间接变（问题 1/2 根因）。
徽章底图 canvas S=48、pixelRatio 2。

## 点击高亮（前端 MapLibreView.tsx）
- `focusSymbol` 把 `room-focus-*`（fill/line）按 `kind=='room'`、`road-call-focus*` 按 `kind=='relEdge'` setFilter。
- **坏点**：`room-focus-*` filter 旧 `kind:"room"`/`roomLabel`，而符号已是 `kind:"symbol"` 的 Point → 永不匹配，
  点击无任何徽章/文件高亮反馈（问题 3a 根因）。
- `road-call-focus` 用 relEdge 几何（沿街道网格/backbone 走廊弯绕路由），端点落房间矩形边而非徽章中心，
  且路径不是直连 → 看不出 glyph→glyph（问题 3b 根因）。
- DIM 仅压暗 `symbol` 的 text-opacity，未压 icon、未高亮选中符号。

## 关系数据可用性
`buildGraphIndex` 已从 relEdge 要素建 `outAdj/inAdj`（含跨文件），`nodeIndex` 有名/类型。
symbol 要素几何即徽章经纬度 → 可建 `symbolId → [lng,lat]` 用于客户端直连。

## 既有功能（须保持）
territory 色块、徽章字母体系、面包屑、包选择（district 点击 + 分散度面板）、清除入口 A/B/C/D、适应全图。
