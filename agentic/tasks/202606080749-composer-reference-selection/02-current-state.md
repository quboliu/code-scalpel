# 现状分析

## 当前实现位置

- `web/app/src/components/composer/Composer.tsx`
  - `confirmReference(ref)`：按 `kind + id` 去重并追加引用，随后删除触发片段并关闭触发浮层。
  - `selectReferenceCandidate(index)`：从 `candidates[index]` 取候选，并转为 `{kind, id, label}`。
  - `removeReference(ref)`：按 `kind + id` 从 `references` 过滤删除。
  - `BrowseModal onPick={confirmReference}`：浏览全部选中后走同一确认逻辑。

- `web/app/src/components/composer/useCandidates.ts`
  - 定义 `GroupedCandidate`：`{kind, item}`。

- `web/app/src/components/composer/types.ts`
  - 定义 `ComposerReference`：`{kind, id, label?}`。

## 关键路径

1. 用户输入 `@`，`useCandidates` 返回跨 kind 的扁平候选列表。
2. 用户在内联浮层按 Enter / Tab 或点击候选。
3. `selectReferenceCandidate` 将候选转成 `ComposerReference`。
4. `confirmReference` 判断是否已存在同 `kind + id` 的引用。
5. 不存在时调用 `onReferencesChange([...references, ref])`。
6. 选择完成后删除 textarea 中的触发片段并关闭浮层。
7. 托盘删除 chip 时，`removeReference` 过滤掉同 `kind + id` 的引用。

## 调用链

- `MentionPopover.onSelect`
  - `selectReferenceCandidate(index)`
  - `confirmReference(ref)`
  - `onReferencesChange(next)`
  - `stripTriggerFragment()`
  - `setTrigger(null)`

- `BrowseModal.onPick`
  - `confirmReference(ref)`

- `ReferenceTray.onRemove`
  - `removeReference(ref)`
  - `onReferencesChange(next)`

## 已知问题

- 引用选择规则仍散在 `Composer.tsx` 内部，和 UI 状态、键盘事件、触发片段删除混在一起。
- 候选转结构化引用、去重追加、删除引用这些稳定规则没有直接单元测试。
- `BrowseModal` 和内联候选虽然复用 `confirmReference`，但复用点隐藏在组件 callback 中，后续修改不容易看出这是同一条引用确认路径。

## 上下游影响

- 上游：ADR 0015 的结构化 `@` 引用契约。
- 下游：`ReferenceTray` 显示的 chip、发送给父级 surface 的 `references` 数组、后端后续 Composer Context Resolution。
- 不影响：候选 fetcher、`MentionPopover` 展示、`BrowseModal` 预览、后端 resolver。

## 架构摩擦

当前 `Composer.tsx` 仍承担过多职责：UI 编排、触发解析、命令选择、引用选择。引用选择规则本身 interface 很小，删除测试后这些复杂度会在调用者中重新出现，说明它适合成为一个更深的 module。抽出后可以提升 locality：引用增删规则集中在一个地方，测试也围绕这个 interface 展开。
