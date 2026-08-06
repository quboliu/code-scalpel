# 方案设计

## 方案

在 `buildRooms()` 中新增 `symbolAnchorByID`，记录每个 symbol 实际 emit 到 GeoJSON 的世界坐标：

- 叶子符号：leaf rect center。
- 容器符号：成员 bbox 顶部中点。

关系路径使用规则：

- `roomRectByID` 保留给布局、避让、router 构造。
- `symbolAnchorByID` 作为所有可视关系路径的首尾点。
- cross-file 路由直接把 `symbolAnchorByID` 传入 `routeAlongBackbone()`。
- intra fallback 使用带锚点的正交路由，首尾替换为 `symbolAnchorByID`。

## 兼容性

- GeoJSON 字段不变。
- `segmentIds` 仍由实际路径折线生成。
- 前端无需修改。

## 回滚

恢复 `roomCenter()` 取 `roomRectByID` 中心，并让 fallback 回到旧 `routeOrthogonal()` 即可。

## 验证

- 增加/调整 Go 测试覆盖容器 symbol 锚点与 relEdge/RoadSegment 端点一致。
- live API 对账 `Analyze -> AnalysisResult` 最近 RoadSegment 端点距离目标 symbol 接近 0。
- 真实页面点击验证 RoadSegment 高亮仍工作。
