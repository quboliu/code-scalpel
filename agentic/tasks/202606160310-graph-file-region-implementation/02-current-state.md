# 现状分析

当前实现中的主要问题链路：

1. `buildRooms` 使用 `box := insetRect(buildingRects[file], buildingWall)` 作为符号布局主空间，再把 `fileProvinces[file]` 作为裁剪参数传给 `arrangeSymbolsByDegreeInProvince`。
2. `radialLayoutCenter` 只要旧 `box` 中心在 province 内，就直接使用旧矩形中心。
3. `centerOutCandidate` 先受 `rayRectExitDistance` 限制，最后 `clampPointToRect`，`validSymbolPoint` 也要求 `pointInRect`。
4. `symbolSeedRect` 基于旧 `box.W/H` 计算 seed rect，并将 `sl.seed` 喂给 `newFileRouter`。
5. `buildRouteCtx` / `buildRoadNetwork` / `buildFileBackbones` 仍从 `buildingRects` 取 rect center 和 `rectExit`。

Claude 评审还指出两个可复用资产：

- `computeSymbolTerritories` 中已有 polygon mask / 扫描线思路，可下沉给 `FileRegion` 内部采样，但不要复活符号多边形输出。
- `backbone` / `routeAlongBackbone` / `accumulatePoly` 已是统一路网原语，文件内路由应下沉复用，而不是继续保留网格 `newFileRouter`。

本任务在 `feat/graph-file-region-geometry` 分支和独立 worktree 中进行，主分支保持干净。
