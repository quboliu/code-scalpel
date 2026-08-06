# 交付说明：地图符号被包级标签遮蔽诊断

本任务为纯诊断任务，目标是确认 `ContextAssembler` / `NewContextAssembler` 一跳关系中，`NewContextAssembler` 只有点击后才显现的根因，并全局排查是否存在同类问题。

结论：根因是包级 `districtLabel` 与符号点共享同一锚点，并且前端 `district-label` 图层在 `symbol` 图层之后绘制；点击符号时，前端会通过 `symbol-focus-icon` / `symbol-focus-label` 顶层强制重绘选中符号及一跳邻居，所以 `NewContextAssembler` 才在点击 `ContextAssembler` 后显现。预览 GeoJSON 中 `districtLabel:pkg/rag#0` 与 `func:...pkg/rag.NewContextAssembler` 的坐标完全一致，均为 `[-2.8962573, 1.7791697]`。

全局排查结果：当前预览数据共有 6284 个 symbol、721 个包/文件标签；在 symbol 首次出现的近似 zoom `z=7` 下，包标签与 symbol 中心完全同点的情况有 114 对，28px 内潜在碰撞有 1615 对，其中包标签 574 对、文件标签 1041 对。因此这不是 `pkg/rag` 的孤例，而是标签锚点与符号布局没有统一避让策略的全局问题。

新增布局约束理解：如果符号圆直径为 `x`，则所有符号圆心到最近文件地块边界的距离必须 `>= 2.5x`。当前算法只保证中心在 FileRegion 内，并用与实际渲染圆直径无关的 `clearance` 做软内缩；它没有把 `2.5x` 作为硬约束。按当前图标尺寸估算，在首次出现的 `z=7` 下圆直径约 21.5px，要求边距约 53.8px；现状 6284 个 symbol 中有 6209 个不满足这个屏幕口径，说明后续需要从布局算法层面做约束式重构，而不是只调图层顺序。

建议下一步：把 label placement 与 symbol placement 统一到同一套几何约束内。符号布局应先计算文件地块的可行内缩区域（边界距离 `>=2.5x`），再按 degree 从中心向外做 Poisson-disk / farthest-point 采样；包/文件标签应在同一候选空间内避让符号，或在符号 LOD 中退场，避免与符号争用同一锚点。
