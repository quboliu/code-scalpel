# 05 交付 · 布局深化（z3 函数房间 + 包内递归路网）

task: 202606130151-graph-map-visualization
状态: B1 ✅已闭环（read-time）；A1 ⏳进行中（z3 函数房间，layout 流水线+schema，P 级）

## 形态拍板（带图问答）

- 楼内函数 = 楼层平面图（房间，面积∝LOC，走廊连调用）。
- 包内路网 = 递归 Gabriel 骨架走廊（全图自相似 fractal）。
- 原则：一套布局法则、全图自相似；UI 照搬地图软件室内地图，缩放层层揭开。

## B1：包内递归骨架走廊（已闭环）

- **变更**：`map_geojson.go` 把 backbone 抽成可对任意 rect 集合建 Gabriel 图的核心
  `newBackbone`/`rectsToBackbone`；新增 `buildFileBackbones`（每社区一套文件级骨架）+
  `routeAlongBackbone`/`pathDirected`（predMemo 缓存）。社区内 `local` 边改为沿该社区文件骨架
  走廊路由（源楼→闸→骨架→闸→目标楼，复用骨架边=包内 bundling），缺骨架（单文件社区）直线兜底。
- **测试**：`TestIntraPackageBackboneRouting`（a→c 经 b 走廊 >2 点）+ 既有契约/M3-B 测试全绿。
- **live**（dogfood，仅 rebuild server）：601/601 local 全部走廊路由（均 5.9 点、最大 14，零直线）；
  console 0。
- **诚实评估**：社区文件数分布 = 大(≥8) 9 个(最大 32)、中(4–7) 27、**小(<4) 117**。B1 对 36 个
  非平凡包（尤其 9 个大包）去直线交叉效果明显；对 117 个小包视觉上近乎直连（小包本就无可绕行）。
  即所截 pkg/api/project（少文件）效果不显著属正常。
- **可选打磨**（未做）：道路折线曲线平滑（贝塞尔细分）给"曲线"观感，对全路网生效。

## 楼排布重做：包内 treemap 城市街区（已闭环，read-time）

用户 live 反馈"包内还是乱"——诊断真因不止 B1 路形，更在**楼是力导向散摆** + 过境街道。用户拍板
"重做"，楼排布选 **Treemap 城市街区（带街道留白，非砖墙）**。

- **变更**（`map_geojson.go`，读时纯函数）：`arrangeBuildings` 把各区文件楼按 squarified
  `squarifyTreemap`（面积∝AreaTier 代表函数数、楼间 `streetPad`=街道、区内缩 `districtInset`）
  摆进该区**固化 bounds**（区宏观位置仍取固化=有机，只重排区内）；`buildRoadNetwork` 改用重排后
  楼 rect 定端点 + 文件骨架。**不改 schema、不重跑 worker**（形态锁定后 Phase 2 下沉）。
- **测试**：`TestSquarifyTreemap`（全放置/不越界/不重叠/面积∝权）+ 既有全绿。
- **live**（仅 rebuild server）：483 楼 0 越出所属区 bounds；大包（javajdt 32f、agent/tools 27f）
  内部=干净 treemap 城市街区 + 街道留白，宏观有机位置不变；console 0。对比力导向散摆质变。
- **截图**：`~/WorkSpace/DataVolume/pics/TM-世界视图/中景/大包-*.png`。
- 为精准导航验证，`MapLibreView.tsx` 加只读 `window.__csmap` 句柄（不改行为）。

## 仍未做（接着干）

- ③ **过境街道 LOD**：拉进包时压暗"只是路过"的跨包街道（当前仍叠在包上添乱）。
- ④ **A1 z3 函数房间**：楼内 treemap 房间（面积∝LOC）——须 layout 流水线+symbol+Neo4j schema+
  worker 重跑（P 级），详见下。
- 楼排布 Phase 2 固化下沉（按真实 LOC 而非 AreaTier 代表值）。

## A1：z3 函数房间（待做，P 级）

设计见 `03-design-layoutdeepen.md`。须 layout 流水线带符号+行号、保留楼内调用边、每文件 treemap
摆房间、楼尺寸∝内容、楼内递归骨架、Neo4j 新 `LayoutRoom`/`LayoutInteriorEdge` 持久化、GeoJSON+
前端房间渲染+zoom-gated LOD、worker 重跑。切片 A1-data→layout→persist→geojson+前端→worker。
**这是用户最想要的"缩放到函数"，下一步主攻。**

## 部署

B1：`up -d --build server`（read-time，无需重跑 worker）。A1 完成后需 worker 重跑 layout_rebuild。
