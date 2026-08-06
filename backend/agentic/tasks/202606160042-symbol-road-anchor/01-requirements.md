# 需求分析

## 背景

用户在点击 `Analyze` Method 后发现紫色 `RETURNS` 关系线在画面中突然结束，没有落到任何可见节点。排查 live GeoJSON 发现部分 `Analyze -> AnalysisResult` 路径的 RoadSegment 端点没有贴到目标 symbol 徽章。

## 目标

- 所有关系路径端点必须落到实际渲染的 symbol 徽章锚点。
- 容器符号（Struct/Class 等）不能再用成员 bbox 中心作为关系路径可视终点。
- 保持现有 RoadSegment/RelationshipPath 契约和路网高亮逻辑。

## 非目标

- 不改变符号布局算法。
- 不改变路网粗细语义。
- 不改变前端交互契约。

## 验收

- `Analyze -> AnalysisResult` 这类跨文件 `RETURNS` 路径的 RoadSegment 端点与 `AnalysisResult` symbol 点接近重合。
- 图模块测试通过。
- 前端真实页面仍能点击并高亮 RoadSegment。
