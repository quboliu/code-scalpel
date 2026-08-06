# 05 交付 · 布局深化（z3 函数房间 + 包内递归路网）

task: 202606130151-graph-map-visualization
状态: ✅全闭环（read-time）——B1 包内走廊 + 楼 treemap 街区 + ③过境街道 LOD + ④A1 z3 函数房间 + cutover 旧图谱下线/新地图上线，均 land+live 验。后续仅 Phase 2 固化下沉 / MVT 瓦片 scale / A2 楼内调用边（可选）。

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

## ③ 过境街道 LOD（已闭环，frontend）

`style.ts` 道路 line-opacity 随 zoom 分层：干道/casing/街道宏观实、拉进包内压暗退场；小路反向
提亮当主角。live：大包深缩放下过境街道淡出、街区+小路凸显、console 0。

## ④ A1：z3 函数房间（已闭环，read-time）

**关键决策**：符号不在固化布局，但可**读时从原图查**（非 worker！）→ A1 也走 read-time，无 schema/
worker 重跑，与全局 read-time 派生一致、迭代快。

- **变更**：`pkg/graph/neo4j/symbols.go` 新增 `ReadProjectSymbols`（按 label 取 Function/Method/
  Struct/... 顶层声明，带 file+start/end_line；类型在 label 非 kind 属性——live 验出）；
  `GetMapGeoJSON` 读时按 file 归组传入；`buildRooms` 每楼内 squarified treemap 摆符号房间
  （面积∝LOC、楼墙 buildingWall 内缩、房间间 roomPad 走廊）。前端 `style.ts` room-fill（按
  symbolKind 淡彩 -100 档）/room-outline/room-label 三层 + 深缩放 LOD（zRoom=wz+5）；
  `MapLibreView` 房间点击弹「函数名 + 类型 + 行数」。
- **测试**：`TestBuildRooms`（每符号一房间/落楼内/面积∝LOC）+ 既有全绿。
- **live**（dogfood）：6284 房间全部落在所属楼内、0 缺失；拉进文件见函数房间网格——名(synthesizeTraceEdges
  /renderSourceScope/...)+面积∝LOC+蓝(Function)绿(Method)淡彩；console 0。截图
  `~/WorkSpace/DataVolume/pics/A1-房间-*.png`。
- **诚实**：① 早期截图"空白"是**渲染时序假阴**（4 目标循环截太快 + 浅色半透明），非真 bug——
  queryRenderedFeatures 实测 550 房间在渲，深缩放+提对比后清晰。② geojson 含房间后 4.26MB（未压），
  redis 级需 MVT 瓦片（scale 后续）。

## 仍未做（后续）

- 楼排布 + 房间 Phase 2 固化下沉（按真实 LOC 而非 AreaTier 代表值，且 read 变 dumb）。
- 4.26MB geojson → MVT 瓦片（scale）。
- 楼内调用边（房间间小路，A2，可选）。

## 部署

B1：`up -d --build server`（read-time，无需重跑 worker）。A1 完成后需 worker 重跑 layout_rebuild。

## Cutover：旧图谱前端下线、新地图上线（用户 2026-06-13 拍板）

布局深化四件事齐活后，用户拍板"把老的图谱前端下线、上线新的"——即 G6 退役（此前押后）。

- **变更**：`graph/page.tsx`（Graph 标签目标 `/codesets/[id]/graph`）默认渲染 **MapLibre 地图**
  （`./map/_map/MapLibreView`）；旧 React Flow(`_v2`)/G6(`_legacy`)两套引擎**下线**（不再有 UI 入口），
  仅留 `?engine=rf` / `?engine=g6` 隐藏逃生口（待确认地图功能对等后清理删除）。`/graph/map` 路由保留。
- **live**：`/codesets/<id>/graph`（Graph 标签）`__csmap` 在、url=`/graph`、330 区+506 路渲染、console 0。
  正常用户点 "Graph" 即进新地图。
- **未删**：`_v2`/`_legacy` 代码暂留（对等才删，不丢功能）；旧 graph 的搜索/查询等若有缺，待用户反馈
  再决定补功能 or 删代码。`/graph/catalog`（独立目录工具）未动。
