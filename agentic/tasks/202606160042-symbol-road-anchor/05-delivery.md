# 交付总结

用户指出截图中紫色线后面突然结束、没有节点。该问题确认存在，根因不是箭头样式，而是关系路径端点用错了几何点：容器 symbol 的可见徽章在成员 bbox 顶部，但 cross-file 关系路径使用成员 bbox 中心作为终点，导致 `RETURNS -> AnalysisResult` 紫色 RoadSegment 接到一个没有可见节点的位置。

本次修复在 `buildRooms()` 中引入 `symbolAnchorByID`，把每个 symbol 实际 emit 到 GeoJSON 的 Point 作为关系路径可视端点。`roomRectByID` 仍保留给布局、避让、router 使用；`symbolAnchorByID` 成为 relEdge 首尾点事实源。cross-file 路由、直线兜底和 intra fallback 都改为接到实际 symbol 锚点。

已完成验证：`go test ./pkg/api/graph` 通过；server 已部署并健康；live API 对账显示 13 条 `Analyze -> AnalysisResult` 的目标端点距离已从约 `0.0744` 降到约 `4e-7`；真实前端点击验证显示目标 `AnalysisResult` 附近同时存在 focus icon 和高亮 RoadSegment，Console errors 为 0。任务闭环。
