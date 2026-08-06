# 02 现状分析 · M3 道路层

task: 202606130151-graph-map-visualization

## 边的当前全链路（M1 直线）

1. **算（Go 布局包）** `pkg/graph/layout/compose.go:529 buildEdgeRoutes`：
   把文件级有向聚合边 `fg.directed` 映射成 `EdgeRoute`，`Points = [源楼世界点, 目标楼世界点]`
   （两点直线），`CrossCommunity = 端点社区不同`，跨区时填 `CommunityA/B`（字典序），
   `Weight`、`SemanticClass`、`Arrow`。
   - 另有 `Result.Aggregates []CommunityEdgeAggregate{CommunityA, CommunityB, SemanticClass, Weight}`
     —— **社区对级聚合已算好但当前未落盘、未进 GeoJSON、未渲染**（M3 干道可直接用其口径）。

2. **固化（Neo4j）** `pkg/graph/neo4j/layout.go:971 replaceEdgeRoutes`：
   `LayoutEdgeRoute` 节点，`points` 扁平化 `[x0,y0,x1,y1,...]`。

3. **读（Neo4j → Result）** `layout.go:637 ReadLayoutGeometry` → `readLayoutByVersion`：
   - `Communities`：携 **ID + Bounds(X/Y/W/H)**（`layout.go:748` 社区 cursor）✅。
   - `EdgeRoutes`：携 source/target/semantic_class/cross_community/points/端点/arrow/weight/
     community_a/community_b/corner_radius（`layout.go:803 readLayoutEdgeRoutes`）✅。

4. **派生 GeoJSON** `pkg/api/graph/map_geojson.go:135 buildMapGeoJSON`：
   每条 `EdgeRoute` → 一个 `kind:"edge"` LineString，props 带 `semanticClass/crossCommunity/
   weight/source/target`。投影 `projection` 把世界坐标线性映射到经纬度小窗口。

5. **渲染（前端）** `web/.../_map/lib/style.ts:106 buildLayers`：
   单一 `edge` line 层，`filter kind==edge`，`minzoom = worldZoom+1`，色按 `semanticClass`
   （`crossCommunity` 走灰干道色 `EDGE_TRUNK`），宽度 `interpZoom`。→ **所有边一条层、直线、
   拉近全交叉 = 毛线团**。

## 关键发现（决定 M3 设计）

- **读时已有全部派生路网所需数据**：`Communities.Bounds`（闸点）+ `EdgeRoutes`（含
  `CommunityA/B` / `CrossCommunity` / `Weight` / `SemanticClass` / 两端世界点）。
  → **可在 `map_geojson.go` 读时纯函数派生整张路网，不改 Go 布局 / 不改 Neo4j / 不重跑 worker**。
  这是 M3 迭代速度的命门：改路形 = rebuild server（秒级），而非 layout_rebuild 异步（分钟级）。
- ADR 0023 修订一已定路网模型雏形：「跨区边走『街道—匝道—干道』三段式，干道为共享几何
  （粗细∝流量），高亮永远与路网重合」——M3 正式实现它，但路由改用闸点+共享干道（廉价确定性），
  不用修订一提的网格 A*（R 阶段实测性能炸点）。
- `EdgeRoute` 结构已有 `Points [][2]float64` 折线字段、`Arrow`、`Weight` —— 折线升级零结构改动。

## 不动的部分

worker 布局子进程、`layout_rebuild` 异步链、Neo4j `LayoutEdgeRoute` schema、M1/M2 已验收的
节点/区/楼几何。M3 只在「读 → GeoJSON → 渲染」末三段做派生与分层。
