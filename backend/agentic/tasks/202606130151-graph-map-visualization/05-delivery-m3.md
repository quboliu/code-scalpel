# 05 交付 · M3 道路层（边 → 地图路网）

task: 202606130151-graph-map-visualization
状态: ✅ 已闭环（read-time 派生；视觉验收过 = 用户硬性准则"对齐真实地图"达成）

## 一句话

把 M1 的"file→file 直线边"升级为**真地图式分级路网**：社区中心建 **Gabriel 平面骨架**，
干道沿骨架走廊路由、流量累加分级（中央走廊→粗高速），跨区街道复用同一走廊 = bundling，
配 LOD。彻底消除"拉近毛线团"与"干道穿城"。

## 变更说明

- **后端** `pkg/api/graph/map_geojson.go`：
  - `buildRoadNetwork`（读时纯函数）：`buildBackbone`（Gabriel 图，平面+含 EMST 连通）→ 跨区流量
    聚合到社区对 → 每对沿骨架 `dijkstra` 最短路由由、流量累加到骨架边、记录走廊路径 → 产出
    干道(骨架边 gate→gate)/街道(源楼→沿走廊各闸点→目标楼)/小路(区内直线) 三类带 `roadClass` feature。
  - 新增 `backbone` 类型 + `dijkstra`/`reconstruct`/`gate`/`dist2`、`rectExit`(射线-矩形出口)、
    `weightTier`(对数分档)、`sortedPairKeys`(确定性)。
- **前端** `web/.../_map/lib/style.ts`：单 `edge` 层 → `road-highway-casing`/`road-highway`
  (中性路色+casing+流量分档线宽，常显)/`road-street`/`road-local`(语义色，逐级拉近显，LOD)。
- **测试** `map_geojson_test.go`：契约更新 + `TestBuildRoadNetwork`（聚合/bundling/确定性）+
  `TestBackboneGabrielCorridor`（平面性 + 走廊路由）。
- **文档**：01/02/03-m3 + 04-verification-m3 + 本文件；设计真源 ADR 0023（修订一三段式模型 +
  修订三 MapLibre 底盘）。

## 闭环验收

- 视觉（用户硬性准则）：`M3b-路网-世界视图/中景/拉近1` 三张 live 截图证明 = 平面路网 mesh、
  无穿城、清晰层级、走廊 bundling、匝道汇入高速 → **对齐真实地图达成**。
- 工程：go build/vet/test + tsc 全绿；console 0；canvas 773px；后端 counts 体现分级与走廊
  （干道 widthTier 1..6、街道多跳）。
- 缺陷对账（04）：M3-A 两处 live 缺陷（穿城、世界视图交叉）M3-B 全修。

## 已完成 / 未完成

- ✅ 已完成：M3-A 三级路网骨架 + M3-B Gabriel 骨架走廊路由 + 流量分级 + bundling + 街道/小路 LOD，
  read-time 派生、live 真实数据验收。
- ⏳ 未完成（后续，非本切片）：
  1. **Phase 2 固化**：road 几何/`RoadClass` 下沉 `pkg/graph/layout` + Neo4j 持久化（P 级，单独流程）。
  2. **干道 LOD**：世界视图仅显高 tier 骨架（当前已够干净，可选）。
  3. **scale**：redis（AST 215 万边）geojson decimation + 固化 + 瓦片。
  4. 旧 follow-up（M1/M2 遗留）：Louvain 同名区合并、stale 符号 layout_x 清理、自托管字体。

## 部署

`docker compose -p deployments -f deployments/docker-compose.yml up -d --build server frontend`
（read-time 派生，无需重跑 worker / layout_rebuild）。
