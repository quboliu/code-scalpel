# 需求分析

## 背景

图谱地图已经确认为真实地图心智：边应统一表达为路网。ADR 0024 已接受「统一图谱路网与关系高亮事实源」：点击 symbol、file、package 后，不应再另画独立 focus line，而应高亮既有 RoadSegment，并由 RelationshipPath 提供路径归属和信息框说明。

## 目标

- 点击 symbol 时，高亮该符号一跳关系实际经过的既有路网段。
- 废弃点击态独立 `focus-edge-line` / `focus-edge-arrow` 作为产品行为，避免出现第二套连线。
- 常显路网、点击高亮、信息框关系列表复用同一份关系事实。
- 保留现有符号/文件/package 选中态、信息框、内聚性指标展示。

## 非目标

- 本切片不新增数据库表，不完整落地持久化 `Map Road Artifact`。
- 本切片不重写路由算法，只在现有 GeoJSON 产物中补足一跳路径段索引。
- 本切片优先打通 symbol 点击；file/package 路网聚合可在同一数据结构上继续扩展。
- 本切片不引入 LLM 路径生成。

## 用户故事

- 作为用户，我点击一个符号后，应该看到和它相关的一跳路网在原有道路上点亮，而不是弹出一条与底层道路不重合的临时线。
- 作为用户，我希望公共路只有当前一跳关系实际经过的路段高亮，且共享越多越醒目。
- 作为用户，我希望信息框中的关系列表和地图上亮起的道路来自同一套事实。

## 输入输出

- 输入：后端 `/projects/:id/graph/map/geojson` 的现有 GeoJSON，包含 `symbol`、`relEdge`、`bundle` 等 feature。
- 输出：`relEdge` feature 带上其经过的 `segmentIds`；`bundle` feature 带上稳定 `segmentId`；前端点击 symbol 后按这些 ID 过滤并高亮既有 `bundle` layer。

## 影响范围

- 后端：`pkg/api/graph/map_geojson.go`、`pkg/api/graph/map_router.go` 及相关测试。
- 前端：`MapLibreView.tsx`、`style.ts` 的 focus source/layer 与交互逻辑。
- 测试：GeoJSON 产物测试、前端类型检查或 lint、症状级前端验证。

## 风险

- 现有 `relEdge` 只存整条几何，不存分段归属；补 `segmentIds` 时必须与 `bundle` 的 `segmentId` 完全一致。
- fallback 直线路由若没有对应 `bundle` 段，点击态可能没有路网可亮；需要保证能被追踪或明确降级。
- MapLibre 过滤表达式如果写错，可能导致整层静默不渲染。
- 背景压暗不能把高亮路网也一起压暗。

## 验收

- 点击有一跳关系的 symbol 后，`focus-edge-line` 不再出现；高亮发生在 `road-bundle-intra/cross` 既有道路上。
- 高亮段与常显路网几何重合。
- 信息框仍显示内聚性指标、文件内容、符号关系列表。
- `git diff --check`、相关 Go 测试、前端静态检查通过。

