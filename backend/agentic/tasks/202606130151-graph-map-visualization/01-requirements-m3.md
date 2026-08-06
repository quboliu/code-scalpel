# 01 需求分析 · M3 道路层（边 → 地图路网）

task: 202606130151-graph-map-visualization
级别: A（前端样式 + 后端 GeoJSON 读时派生；不动 Neo4j schema、不动 worker 布局）

## 背景

M1（力导向布局地基）+ M2（MapLibre 真地图渲染）已合 main 并经真实 dogfood 数据 live 验收：
153 个区（包名标签）、楼=文件、缩放/平移/标签碰撞全由 MapLibre 接管。但**边仍是 M1 的直线**
（file→file 两点 LineString），拉近后所有直线交叉 → **毛线团**，与"真地图"差距最大的一块。

北极星（[[feedback-graph-align-to-map-only]]）：唯一准则=对齐真实地图。真地图的路网有三个本质特征，
当前都没有：① **层级**（高速/主干道/小街，粗细分明）；② **LOD**（拉远只见高速网，拉近才显小街）；
③ **走廊/聚束**（去同一目的地的路并道共用走廊，不是各画各的直线）。

## 目标

把 M1 直线边升级为"地图路网"，消除拉近毛线团，呈现真地图式的分级路网：

- **干道（highway）**：社区对之间的聚合高速，一条共享中心线，粗细 ∝ 跨区流量，拉远即可见。
- **街道（street）**：跨社区的文件级边，走"源楼 → 匝道 → 干道 → 匝道 → 目标楼"三段式，
  同一区对的所有边共用干道中段 → 自动 bundling，拉近渐显。
- **小路（local）**：社区内文件级边，区内连线，拉近最深层才显。
- **LOD**：三级道路按 zoom 分层显隐（highway 常显 → street → local 逐级拉近显）。

## 非目标（本切片不做）

- 不做真正的网格 A* 逐边避障（ADR 修订一曾提，实测是 R 阶段性能炸点）；改用闸点+共享干道的
  廉价确定性路由。若实测干道穿越第三区严重，再加轻量绕行作 **M3-B 后续**。
- 不做 z3 符号级道路（符号本期不定位）。
- 不动 Neo4j `LayoutEdgeRoute` schema、不重跑 worker 布局（Phase 1 走读时派生，见 03）。

## 用户故事

作为看图谱的人：我拉远时看到一张清爽的"高速网"——几条粗细分明的干道连起各城区，一眼看清模块
间主干依赖；我拉近某城区时，干道上渐渐"长出"通往各楼的街道，去同一邻区的边并道走同一条走廊，
不再是糊成一团的直线；继续拉近，区内小路才显现。整体像在用 Google Maps 看一座城市的路网。

## 输入 / 输出

- 输入：M1 固化几何（Neo4j）——`Communities`（ID + Bounds 矩形）、`EdgeRoutes`（file→file，
  携 `CrossCommunity` / `CommunityA/B` / `Weight` / `SemanticClass` / 端点）。
- 输出：`GET /graph/map/geojson` 的 edge feature 升级为带 `roadClass`（highway/street/local）的
  道路折线；前端三条 line 层按 roadClass + zoom 渲染。

## 影响范围

- 后端：`pkg/api/graph/map_geojson.go`（读时派生路网，纯函数可测）。
- 前端：`web/.../graph/map/_map/lib/style.ts`（三条道路层 + LOD）。
- 不影响：分析→图谱链、layout_rebuild 异步、worker、Neo4j schema。

## 约束

- 确定性：路网是固化坐标的纯函数（同输入同输出），可进 graphtest 契约。
- 亮色基调（硬性 UI 原则）；道路配色沿用语义类调色板。
- 迭代速度：路形是最需反复调的，Phase 1 读时派生 → 改路形只需 rebuild server（秒级），
  不必走 layout_rebuild 异步重跑（分钟级）。

## 风险

- 干道直线 gate→gate 可能穿越第三区（视觉"高速穿城"）→ 先验后定，必要时加 M3-B 绕行。
- 街道折线点数增加 → GeoJSON 体积上升；dogfood 规模可接受，redis（AST 粒度 215 万边）规模需
  decimation，列为 scale 后续，不在本切片。

## 验收

- dogfood live 截图：拉远只见分级高速网（非毛线团）；拉近渐显街道/小路且沿走廊 bundle；
  干道粗细随流量分明；console 0 error。
- 后端纯函数单测：路网派生确定性 + roadClass 正确 + 三段式端点连通。
