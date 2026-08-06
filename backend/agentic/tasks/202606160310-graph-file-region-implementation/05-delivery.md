# 交付总结

已完成 ADR 0025 的首轮实现切片：

- 新增 `FileRegion` 几何事实源，集中封装 file province 的 bbox、area、visual center、label anchor、contains、boundary exit、boundary distance 与 fallback。
- `buildMapGeoJSON` 在 territory 生成后统一构造 `fileRegions`，building label、symbol layout、route context 和 road network 均改用该事实源。
- 符号布局新增 `arrangeSymbolsInRegion`，按 degree 中心优先在 `FileRegion` 内确定性外扩；旧 `box + province` 入口和旧矩形 seed 算法已删除。
- 文件级 backbone 使用 `FileRegion.VisualCenter` 与 `FileRegion.BoundaryExit`，不再以旧 rect center / rect edge 作为文件级路由几何。
- 文件内关系路由从 `newFileRouter` 矩形网格主链路迁移为符号级 backbone，使用真实 symbol anchor 路由并继续输出原有 relEdge / bundle schema。
- 新增回归测试覆盖：province 中心优先、符号可落旧 rect 外、文件级 gate 使用 province 边界。

验证：`go test ./pkg/api/graph` 与 `go test ./pkg/api/...` 均通过。本轮未触及前端和数据库 schema。
