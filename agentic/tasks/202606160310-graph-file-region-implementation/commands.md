# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成实现任务目录时间前缀 | 成功，`202606160310` |
| 2 | `rg -n "buildRooms\\(|arrangeSymbols|buildRouteCtx\\(|buildRoadNetwork\\(|buildFileBackbones\\(|newFileRouter\\(|symbolSeedRect|roomRectsByFile|fileRouter|rectExit|ringInteriorPoint|computeSymbolTerritories|type backbone|func newBackbone|routeAlongBackbone|pathDirected|accumulatePoly|filletPolyline" pkg/api/graph` | 定位符号布局、文件级路由、文件内路由和可复用原语 | 成功 |
| 3 | `git status --short --branch` | 确认 feature worktree 状态 | 成功，分支干净 |
| 4 | `apply_patch` | 写入实现任务 01-05 文档和命令记录 | 成功 |
| 5 | `sed -n ... pkg/api/graph/map_geojson.go / map_territory.go / map_symbol_layout.go / map_geojson_test.go` | 阅读 graph map 主链路、路由、territory、符号布局和测试上下文 | 成功 |
| 6 | `rg -n "func ringArea|func distPointToRing|func distPointSeg|func insetRect|..." pkg/api/graph/...` | 定位可复用 polygon 与投影工具函数 | 成功 |
| 7 | `apply_patch` | 新增 `map_file_region.go` | 成功 |
| 8 | `apply_patch` | 新增 `arrangeSymbolsInRegion` 与 region-aware seed/anchor 输出 | 成功 |
| 9 | `apply_patch` | `buildMapGeoJSON` 构造并使用 `fileRegions` | 成功 |
| 10 | `apply_patch` | `buildRouteCtx` / `buildRoadNetwork` / file backbone 迁移到 `FileRegion` | 成功 |
| 11 | `apply_patch` | `buildRooms` 迁移到真实 symbol anchor + 符号级 backbone，移除主链路 `newFileRouter` 依赖 | 成功 |
| 12 | `apply_patch` | 更新旧测试调用，新增 FileRegion 布局与 gate 回归测试 | 成功 |
| 13 | `gofmt -w ... && go test ./pkg/api/graph` | 首轮格式化与 graph 包测试 | 失败，`map_file_region.go` 有未使用变量 |
| 14 | `apply_patch` | 清理未使用变量 | 成功 |
| 15 | `gofmt -w pkg/api/graph/map_file_region.go && go test ./pkg/api/graph` | 重新运行 graph 包测试 | 成功 |
| 16 | `rg -n "newFileRouter\\(|roomRectsByFile|arrangeSymbolsByDegreeInProvince|..." ...` | 结构检查旧主链路残留 | 成功，发现旧 `box + province` 入口仍在 `map_symbol_layout.go` |
| 17 | `apply_patch` | 删除旧 `arrangeSymbolsByDegreeInProvince` / `arrangeSymbolsInProvince` 入口并迁移测试 | 成功 |
| 18 | `apply_patch` | 删除旧矩形候选/seed 死代码 | 成功 |
| 19 | `gofmt -w ... && rg ... && go test ./pkg/api/graph` | 清理后格式化、结构检查和测试 | 失败，`rg` 无匹配返回 1 导致测试未执行 |
| 20 | `rg ... || true && go test ./pkg/api/graph` | 容错结构检查并运行 graph 包测试 | 成功 |
| 21 | `go test ./pkg/api/...` | 扩大到 API 包测试 | 成功 |
| 22 | `git diff --stat` / `git status --short --branch` / `rg -n "newFileRouter\\(|roomRectsByFile|..." pkg/api/graph || true` | 查看当前 diff、分支状态和旧主链路残留 | 成功 |
| 23 | `apply_patch` | 补充验证记录、交付总结和命令记录 | 成功 |
| 24 | `git diff --check` / `git diff --stat` / `git status --short --branch` | 最终提交前检查工作区 | 成功，无空白错误 |
| 25 | `git add ... && git diff --cached --stat && git diff --cached --check` | 暂存实现与任务文档，检查 staged diff | 成功，10 个文件，560 行新增、313 行删除 |
| 26 | `apply_patch` | 补充最终命令记录 | 成功 |
| 27 | `git commit -m "feat(graph): 统一文件地块几何事实源" -m "task: 202606160310-graph-file-region-implementation"` | 提交实现切片 | 成功 |
| 28 | `git push` | 推送 feature 分支 | 成功 |
