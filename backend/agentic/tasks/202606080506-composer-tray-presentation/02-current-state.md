# 02 现状分析

## 当前实现

相关文件：

- `web/app/src/components/composer/ReferenceTray.tsx`
  - 对每个 `ComposerReference` 渲染一个 removable chip。
  - className 里直接调用 `referenceKindTone(ref.kind)`。
  - icon 位置直接调用 `referenceKindIcon(referenceKinds, ref.kind, 'h-3 w-3')`。
- `web/app/src/components/composer/CommandChip.tsx`
  - 固定渲染 `/` 模式 chip。
  - 使用 `Slash` 和 `X` 图标。
  - 不按 command category/source/targetType 分支，没有 kind presentation 规则。
- `web/app/src/components/composer/Composer.tsx`
  - 负责把 `commandLabel` 传给 `CommandChip`。
  - 负责把 `references` 和 `referenceKinds` 传给 `ReferenceTray`。

## 架构摩擦

上一轮后，候选态和浏览态的 kind 展示已经通过 `referenceKindPresentation(...)` 集中。但已选中 chip 状态仍直接使用原子函数。

按 deletion test，如果删除 `referencePresentation`，`ReferenceTray` 的 tone/icon 规则会重新散回 UI；这说明 `ReferenceTray` 也应消费更深的 presentation Module，而不是继续拼装原子函数。

## CommandChip 判断

`CommandChip` 当前没有重复的 command presentation catalog：

- 只有一个固定 slash icon。
- 只有 `name` 和 clear button。
- command group/source/category presentation 在 `commandGroups.ts` 和 `MentionPopover` 的 command row 中处理。

因此本切片不抽 command presentation，避免制造没有第二个 adapter 的假 seam。

## 上下游影响

- 上游：`Composer` 传入 `ReferenceKindConfig[]` 不变。
- 中游：`ReferenceTray` 改为通过 `referenceKindPresentation(...)` 获取 icon 和 tone。
- 下游：chip DOM 和 remove 行为保持不变。
