# 01 需求分析

## 背景

上一轮已将 `BrowseModal` / `MentionPopover` 的 `@` 引用 kind 展示收敛到 `referenceKindPresentation(...)`。但引用被选中后会落到 `ReferenceTray` chip，当前 `ReferenceTray` 仍分别调用 `referenceKindTone(...)` 和 `referenceKindIcon(...)`。

`CommandChip` 也属于 composer 已选中状态展示，但现状只渲染固定 `/` 模式 chip，不按 command kind/category 分支展示，暂未发现重复 presentation 规则。

## 目标

- 让 `ReferenceTray` 使用共享 `referenceKindPresentation(...)`。
- 保持已选中 `@` chip 的视觉、移除行为、结构化引用负载不变。
- 补充 `ReferenceTray` 测试，覆盖 registry icon 优先、fallback tone 和 remove 行为。
- 记录 `CommandChip` 本轮不改的依据。

## 非目标

- 不改 `ComposerReference` 数据结构。
- 不改 `CommandChip` 的视觉与行为。
- 不改 `/` 命令分组、排序、arm-the-turn 行为。
- 不改 `BrowseModal` / `MentionPopover`。
- 不改后端 resolver 或 API。

## 用户故事

- 作为维护者，我希望引用从候选态到已选中 chip 状态都复用同一套 kind presentation 规则。
- 作为后续开发者，我希望调整某个 `ReferenceKind` 的 icon/tone 时，不需要额外记住 `ReferenceTray` 的散落调用。

## 输入输出

- 输入：`ComposerReference[]`、`ReferenceKindConfig[]`。
- 输出：已选中 `@` 引用 chip，包含 kind tone、icon、label、remove button。

## 影响范围

- `web/app/src/components/composer/ReferenceTray.tsx`
- 新增 `web/app/src/__tests__/components/composer-reference-tray.test.tsx`
- 任务文档。

## 风险

- 如果 icon className 没有保持，chip 内 icon 尺寸可能改变。
- 如果 tone 没有通过 presentation 传递，chip 颜色可能回归。
- 如果测试对 DOM 结构绑定过紧，后续样式微调会造成脆弱测试。

## 验收标准

- `ReferenceTray` 不再直接调用 `referenceKindTone(...)` 和 `referenceKindIcon(...)`。
- `ReferenceTray` 使用 `referenceKindPresentation(...)` 取得 icon/tone。
- `CommandChip` 经现状分析确认无需改动。
- Composer 相关目标测试通过。
- 前端 build 通过。
- 重建 `frontend` 容器并完成真实页面验证。
