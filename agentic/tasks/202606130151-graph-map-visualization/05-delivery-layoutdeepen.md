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

## A1：z3 函数房间（进行中，P 级）

设计见 `03-design-layoutdeepen.md`。须 layout 流水线带符号+行号、保留楼内调用边、每文件 treemap
摆房间、楼尺寸∝内容、楼内递归骨架、Neo4j 新 `LayoutRoom`/`LayoutInteriorEdge` 持久化、GeoJSON+
前端房间渲染+zoom-gated LOD、worker 重跑。切片 A1-data→layout→persist→geojson+前端→worker。
**这是用户最想要的"缩放到函数"，下一步主攻。**

## 部署

B1：`up -d --build server`（read-time，无需重跑 worker）。A1 完成后需 worker 重跑 layout_rebuild。
