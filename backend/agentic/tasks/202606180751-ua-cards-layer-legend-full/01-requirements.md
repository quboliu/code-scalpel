# 01 需求分析

## 背景

Understand Anything 原生 `LayerLegend` 会显示所有 layer；进入 layer-detail 后，当前 layer 高亮，其他 layer 降低透明度。Cards 当前 legend 只显示前 `3` 个 layer，并用 `+N层` 折叠剩余 layer，这和 UA 的全量展示不一致。

## 目标

- Cards layer legend 展示所有 layer。
- 进入某个 layer 后，当前 layer 保持高亮，其他 layer 保持 dimmed。
- 保留现有横向滚动能力，避免挤压画布。

## 非目标

- 不增加 layer legend 点击切层，因为 UA 原生实现也没有点击切层。
- 不改 layer 数据、布局、节点或边线。

## 验收标准

- overview 状态 legend item 数量等于 layer 总数。
- drill-in 后 legend item 数量仍等于 layer 总数，且当前 layer 有 active 样式。
- 前端构建通过，真实浏览器 console errors 为 `0`。
