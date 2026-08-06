# 交付总结

已按 `grill-with-docs` 的 ADR 流程新增文件级几何事实源决策：`docs/adr/0025-graph-map-file-region-geometry.md`。该 ADR 明确 `FileRegion` 是 graph map 文件级唯一几何事实源，`buildingRects` 只作为 territory seed 与 fallback，符号布局、文件标签、路由 anchor、boundary gate 和文件内路由必须迁移到同一几何模型。

同步更新 `CONTEXT.md`，新增 canonical 术语“文件地块（FileRegion / File Region）”。本轮未修改业务代码。
