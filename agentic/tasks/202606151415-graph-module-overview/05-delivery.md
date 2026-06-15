# 05 交付总结与闭环

## 文档信息

- Task ID: 202606151415-graph-module-overview
- 需求标题: `/codesets/[id]/graph` 模块实现总览
- 日期: 2026-06-15
- 负责人: Codex

## 交付摘要

本次为纯代码阅读与现状梳理，未改业务代码。当前 `/codesets/[id]/graph` 裸路由由 `page.tsx` dispatcher 默认加载 MapLibre 真地图实现，`?engine=rf` 与 `?engine=g6` 分别保留 React Flow V2 和 G6 legacy 隐藏逃生口。主链路为前端 `MapLibreView` 读取 `/api/v1/projects/:id/graph/map/geojson`，后端 `pkg/api/graph/map_geojson.go` 只读 Neo4j 固化布局版本并并行读取布局几何、符号、关系边与成员归属，再读时派生包/文件地块、符号点、道路层、关系边捆绑，组装成 GeoJSON 供 MapLibre 渲染。布局地基本身由 `layout_rebuild` job 在 worker 中通过 `pkg/graph/layout` 与 `LayoutPrecomputer` 预计算并写回 Neo4j；当前 `manifest/tiles` protobuf 瓦片接口仍保留但前端主路不消费。后续修改应先判断目标落点：纯视觉/LOD 多数改 `map/_map/lib/style.ts`；交互改 `MapLibreView.tsx`；GeoJSON feature、地块、符号、道路、捆绑逻辑改 `pkg/api/graph/map_geojson.go` 及 `map_territory.go`、`map_symbol_layout.go`、`map_router.go`；底层坐标稳定性或布局算法则进入 `pkg/graph/layout`、Neo4j layout 写盘和 worker job 链路。任务已闭环，无验证运行需求。
