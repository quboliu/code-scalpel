# 现状分析

## 当前实现

- `buildRooms()` 为叶子符号生成 Point：`leaf rect center`。
- 容器符号生成 Point：成员 bbox 的顶部中点。
- `roomRectByID` 对容器保存的是成员 bbox。
- cross-file 关系 `roomCenter()` 使用 `roomRectByID[id].CenterX()/CenterY()` 作为路由端点。
- intra fallback `routeOrthogonal()` 也使用矩形中心作为首尾点。

## 问题根因

容器符号的可见徽章点与 `roomRectByID` 中心不一致。对 `struct AnalysisResult` 这类容器，徽章在成员 bbox 顶部，但跨文件 `RETURNS` 路径终点使用 bbox 中心，因此高亮线会接到一个没有可见节点的位置。

live 对账证据：

- `method:...treesitter.*Analyzer.Analyze -> struct:...proto/ir/v1.AnalysisResult`
- `segmentIds` 对应 bundle 不缺失。
- RoadSegment 端点到源 `Analyze` 几乎为 0。
- RoadSegment 端点到目标 `AnalysisResult` 约 `0.0744` 地图单位，不是贴到节点。

## 影响范围

- 后端 GeoJSON 生成：`pkg/api/graph/map_geojson.go`
- 正交兜底路由：`pkg/api/graph/map_layout.go`
- 图模块测试：`pkg/api/graph/map_geojson_test.go`
