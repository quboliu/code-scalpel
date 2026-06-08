# 现状分析

## 当前实现位置

- `web/app/src/components/composer/Composer.tsx`
  - `trigger` state：控制 `@` / `/` 内联候选浮层是否打开，并携带 query。
  - `browseOpen` state：控制 `BrowseModal` 是否打开。
  - `refreshTrigger(text, caret)`：调用 `detectComposerTrigger` 并写入 `trigger`。
  - `afterReferenceConfirm`：确认引用后删除触发片段并 `setTrigger(null)`。
  - `armCommand`：选择命令后删除触发片段并 `setTrigger(null)`。
  - `useComposerKeyboardNavigation.onClose`：Esc 触发 `setTrigger(null)`。
  - `MentionPopover.onBrowseAll`：`setBrowseOpen(true)` 后 `setTrigger(null)`。
  - `BrowseModal.onClose`：`setBrowseOpen(false)`。

## 关键路径

1. 用户输入文本，`handleChange` 调用 `refreshTrigger`。
2. `detectComposerTrigger` 返回 `@` / `/` trigger 或 `null`。
3. `trigger` 不为 `null` 时渲染 `MentionPopover`。
4. 用户按 Esc、确认候选或选择命令时关闭 trigger。
5. 用户点击“浏览全部”时关闭 trigger，并打开 `BrowseModal`。
6. 用户关闭 `BrowseModal` 时，将 `browseOpen` 置为 false。

## 调用链

- `textarea.onChange`
  - `refreshTrigger`
  - `setTrigger`
- `MentionPopover.onBrowseAll`
  - `setBrowseOpen(true)`
  - `setTrigger(null)`
- `BrowseModal.onClose`
  - `setBrowseOpen(false)`
- `useComposerKeyboardNavigation.onClose`
  - `setTrigger(null)`

## 已知问题

- overlay 状态转换散落在多个 callback 里，不容易一眼看出“打开 BrowseModal 必须关闭 trigger”是稳定规则。
- `trigger` 与 `browseOpen` 两个状态实际有关联，但目前由 `Composer.tsx` 手动协调。
- 状态转换没有直接单元测试，只能通过完整 UI 路径验证。

## 上下游影响

- 上游：`detectComposerTrigger` 提供触发解析结果。
- 下游：`useCandidates` / `useCommands` 的 query、`MentionPopover` 是否渲染、`BrowseModal` 是否渲染、键盘 navigation 的 mode。
- 不影响：候选 fetcher、引用选择、命令选择、托盘展示、后端上下文解析。

## 架构摩擦

当前 `Composer.tsx` 仍负责管理多个 overlay state transition。删除这些状态转换后，它们会在所有调用点重新出现，说明这不是一次性 UI 细节。抽出后可以提高 locality：overlay 开关规则集中维护，`Composer.tsx` 只做 UI 编排。
