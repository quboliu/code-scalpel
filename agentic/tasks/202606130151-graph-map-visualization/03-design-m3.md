# 03 方案设计 · M3 道路层（边 → 地图路网）

task: 202606130151-graph-map-visualization

## 路网模型：三段式 街道—匝道—干道（源自 ADR 0023 修订一，本切片正式实现）

把图谱的边按"地图道路层级"分三类，全部是固化坐标的确定性派生：

| roadClass | 语义 | 几何 | LOD（相对 worldZoom wz） |
| --- | --- | --- | --- |
| **highway 干道** | 社区对 (A,B) 间聚合高速 | 一条共享中心线 gateA→gateB | 常显（≈wz）|
| **street 街道** | 跨社区 file→file 边 | 源楼→源闸→**干道中段**→目标闸→目标楼 | wz+2 渐显 |
| **local 小路** | 社区内 file→file 边 | 源楼→目标楼（轻圆角）| wz+3 最深显 |

**bundling 的实现机制**：街道不各画各的直线，而是**复用所属社区对的干道中心线中段**。同一区对 A↔B
的所有跨区边，中段几何完全相同 → 视觉上并道成一条走廊（高速）。这就是"聚束"，且 O(E) 廉价、确定性，
无需 FDEB 的 O(E²) 力学迭代。

## 闸点（gate）算法

社区对 (A,B) 的闸点 = **区中心连线与区 bounds 矩形边界的交点**：

- `gateA = 射线(centerA → centerB) 与 rect(A) 边界的交点`
- `gateB = 射线(centerB → centerA) 与 rect(B) 边界的交点`

矩形-射线交点用 slab 法（解 t = 各边参数，取落在 [0,1] 且在矩形上的最小正 t）。退化（中心重合）
回退用区中心。闸点在边界 → 干道天然不穿源/目标区内部。

## 干道中心线

首版：`highway.Points = [gateA, gateB]` 直线（确定性）。

- **粗细**：`Weight = Σ 该区对所有跨边 weight`（口径同 `EdgeRoute.CrossCommunity && {CommunityA,CommunityB}==(A,B)`）。
  前端按 weight 分档线宽（干道粗、流量越大越粗）。
- **配色**：该区对 dominant `SemanticClass`（众数，tie 字典序），半透明。
- **走廊避让**：首版不避第三区（闸点已避源/目标区内部）。**先 live 验**：若实测"高速穿城"严重，
  M3-B 加廉价单 waypoint 绕行或区级可见图路由（节点仅 153，A* 在区图上跑得起）。先验后定，不预判。

## 街道 / 小路几何

- **街道（跨社区 file 边）**：`Points = [srcPt, gateA, gateB, dstPt]`。其中 (gateA,gateB) 取该边
  `CommunityA/B` 对应的闸点（注意 CommunityA/B 已按字典序，需按 src 实际社区决定 gateA/gateB 朝向）。
  → 中段 gateA→gateB 与干道重合 = bundling。
- **小路（社区内 file 边）**：`Points = [srcPt, dstPt]`（保持直线，靠 local LOD 最深才显，密度可控）。
- 端点 `srcPt/dstPt` 直接用 M1 `EdgeRoute.Points[0]/[last]`（即两端楼世界点），零重算。

## 计算位置（关键决策）：Phase 1 读时派生，Phase 2 下沉固化

- **Phase 1（本切片）**：在 `map_geojson.go` **读时**从 `result.Communities`（闸点）+
  `result.EdgeRoutes`（分类/聚合/复用干道）派生整张路网，emit 带 `roadClass` 的 GeoJSON。
  **不改 Go 布局、不改 Neo4j schema、不重跑 worker。**
  - 理由：路形是 M3 最需反复调的；读时派生 → 改路形只需 `up -d --build server`（秒级）即可 live 看效果，
    无需走 layout_rebuild 异步重跑（分钟级 + 占 worker）。
  - 纪律自洽：**地基（节点/区坐标）已 M1 固化**；道路是其**确定性纯函数派生**，读时算与固化算同果。
    符合"布局是地基、UI 读几何换皮"。
- **Phase 2（路形锁定后）**：把派生函数下沉到 `pkg/graph/layout`（`buildRoadNetwork`），给
  `EdgeRoute` 加 `RoadClass` 字段持久化，读路径变 dumb。本切片不做，避免在路形未定时反复改 schema + 重跑。

## 变更点

1. **后端** `pkg/api/graph/map_geojson.go`：
   - 新增纯函数 `buildRoadNetwork(result) []roadFeature`：算闸点 → 聚合干道 → 分类街道/小路 → 复用干道中段。
   - `buildMapGeoJSON` 用 `buildRoadNetwork` 取代当前"每 EdgeRoute 一条直线"的 edge emit；
     feature props 加 `roadClass`；保留 `semanticClass/weight/source/target/crossCommunity`。
   - 投影 `projection.pt` 复用（路网点同样投影）。
2. **前端** `web/.../_map/lib/style.ts`：
   - `edge` 单层 → 三层 `road-highway` / `road-street` / `road-local`，各 `filter roadClass==...`，
     不同 minzoom（wz / wz+2 / wz+3）+ 线宽（highway 按 weight 分档最粗、local 最细）。
   - 配色沿用 `edgeColor()`；干道半透明、加 `line-blur` 些许柔化（道路观感，非硬线）。

## 兼容性 / 回滚

- 纯派生层改动，无 schema/数据迁移。回滚 = revert 这两文件的 commit。
- 旧 `kind:"edge"` 仍保留（roadClass 作为新增 prop；若前端旧层还在则 highway/street/local 叠加）——
  实施时前端把单 `edge` 层替换为三层，干净切换。

## 三高（工业级）

- **高性能**：路网派生 O(E)（无 O(E²) 力学）；读时算在请求线程，dogfood E≈数千可忽略；
  redis AST 粒度 215 万边为 scale 后续（decimation + Phase 2 固化 + 瓦片）。
- **高可用**：纯函数、无外部依赖、确定性；失败不影响节点/区/楼渲染（道路是叠加层）。
- **高并发**：只读端点，无写；ETag 缓存沿用 M2。

## 验证方案

- 后端纯函数单测：`buildRoadNetwork` 确定性（同输入同输出）、roadClass 正确、街道三段端点连通、
  干道 weight 聚合正确、闸点落在区边界。
- live（dogfood 真实数据，frontend-verify skill）：
  1. 拉远截图——只见分级高速网，干道粗细随流量分明，非毛线团。
  2. 拉近截图——街道渐显且沿走廊 bundle 到干道；再拉近显区内小路。
  3. console 0 error。
- 截图落 `~/WorkSpace/DataVolume/pics/M3-*.png`。
