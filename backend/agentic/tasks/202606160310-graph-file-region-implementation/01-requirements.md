# 需求分析

本任务目标是在 graph map 后端实现 ADR 0025：把最终可视 file province 提升为 `FileRegion`，作为文件内符号布局、文件标签锚点、文件级路由锚点、boundary gate 和文件内路由的共同几何事实源。用户要求不要只修中心点或调参数，而要避免旧矩形模型继续从 `buildingRects`、`box + province`、`sl.seed`、`newFileRouter` 回流。

用户故事：

- 作为 graph map 用户，我放大到某个文件地块时，符号应从该不规则地块的视觉中心向四周均匀扩散，而不是聚集在旧矩形偏角。
- 作为 graph map 用户，我点击符号或文件时，高亮道路应复用真实路网，端点和 gate 应贴近真实 file province / symbol anchor。
- 作为维护者，我希望文件级几何有单一深模块，后续改路由或标签时不需要重新理解多套几何事实源。

验收：

- `api/project/handler.go` 这类 province 明显大于旧 rect 的文件，符号坐标不再系统性偏左下。
- degree 高的符号更靠近 `FileRegion.VisualCenter`，所有 symbol anchor 在 file province 内。
- 文件级 route anchor / gate 不再从旧 rect center / rect edge 推导。
- 文件内关系路由不再依赖 `newFileRouter` 的矩形行列假设。
- 单测覆盖偏移 fixture、几何合同、degree 中心优先和路由端点。
