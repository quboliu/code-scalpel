# 验证记录

## 单元验证

- `go test ./pkg/api/graph`：通过。
- 新增 `TestBuildRooms_RelEdgeEndsAtContainerSymbolAnchor`，覆盖容器 symbol 作为关系目标时，`relEdge` 末端必须落到实际可见 symbol Point，且对应 bundle RoadSegment 必须在量化容差内接到该 Point。

## 部署验证

- `docker compose -f deployments/docker-compose.yml build server`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps server`：通过。
- `curl -fsS http://localhost:8080/health`：通过，server healthy。

## Live API 对账

对 live 项目 `971fb8c1-fad7-4a8a-b181-33132db7f064` 查询 `Analyze -> AnalysisResult` 的 `RETURNS` 关系：

- 候选关系：13 条。
- 修复前目标最近 RoadSegment 距离约 `0.0744` 地图单位。
- 修复后最坏 `lineEndDistance=0`。
- 修复后最坏 `minBundleEndpointToTarget≈4e-7`。

结论：紫色 RETURNS 路径已接到实际 `AnalysisResult` symbol 锚点。

## 前端症状级验证

使用 `agentic/tasks/202606160042-symbol-road-anchor/verify-symbol-anchor.cjs`：

- 点击 `method:...SSAAnalyzer.Analyze`。
- 关系目标为 `struct:...proto/ir/v1.AnalysisResult`。
- `focus-edge-line=0`。
- `road-bundle-highlight=34`。
- 目标附近 `symbol-focus-icon=4`。
- 目标附近 `road-bundle-highlight=34`。
- 信息框类型为 `symbol`。
- Console errors 为 0。

截图：`/tmp/symbol-anchor.png`。
