# 01 需求分析 —— diagram-sets 图范式卡彩虹封面去除

- task-id: `202606050138-diagram-sets-paradigm-card-cover-cleanup`
- 级别：A（前端单组件 UI 改动）
- 触发来源：承接 `202606050108`（doc-collections 同款改造）；用户确认把 `/diagram-sets`「图范式」Tab 的同款彩虹封面也按相同方案收掉。

## 背景

`/diagram-sets` 页「图范式」Tab 的 `DiagramParadigmCard`（`DiagramParadigmWorkspace.tsx`）顶部有 72px hash 渐变封面色条 + 居中白色 `GitFork` 图标，与 doc-collections 改造前同病：并排成彩虹、廉价杂乱。

## 目标

去色条，改「中性图标块内联」：`GitFork` 收进左上中性圆角图标块（`text-white`→中性色），纯白内容卡，与 doc-collections 视觉对齐，全产品统一。

## 非目标 / 约束

- 不删 `coverGradient` 函数与其单测（保留为纯工具；本页改后它在 app 代码零引用，记为可选 follow-up）。
- 不丢功能：visibility Badge、EngineBadge、版本页脚、hover 显示的右上 Fork 按钮全部等价保留；标题行 Badge 不得与 hover 态 Fork 按钮重叠。

## 验收

- live `/diagram-sets`「图范式」Tab 无彩虹色条；`GitFork` 中性图标块清晰可见；console error=0；量化 `linear-gradient` 内联背景=0。
- Fork 按钮 hover 出现且不压住 Badge；tsc/next build 通过；tag-color 单测仍绿。
