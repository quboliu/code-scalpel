# 现状分析

## 当前实现位置

- `web/app/src/components/composer/Composer.tsx`
  - `highlight` state：记录当前高亮候选索引。
  - `activeCount`：根据 `trigger.type` 从 `candidates.length` 或 `commandRows.length` 得到候选数量。
  - `useEffect`：候选数量变化时 clamp `highlight`。
  - `handleKeyDown`：处理 IME guard、上下方向键、Esc、Enter/Tab 选择候选、普通 Enter 提交。

- `web/app/src/components/composer/MentionPopover.tsx`
  - 接收 `highlight`，负责把对应候选行渲染为 active。
  - 组头不占索引，`highlight` 对应扁平 candidates / commands 数组。

## 关键路径

1. 用户输入 `@` 或 `/` 后，`trigger` 打开对应候选浮层。
2. `activeCount` 根据 trigger 类型读取当前候选数量。
3. 候选数量变化时，`highlight` 被限制到合法范围。
4. 用户按 `ArrowDown` / `ArrowUp`，`highlight` 在候选范围内移动。
5. 用户按 `Esc`，关闭 trigger 浮层。
6. 用户按 `Enter` / `Tab` 且有候选时，根据 trigger 类型选择引用或命令。
7. 没有 selection 消费时，普通 `Enter` 提交消息；`Shift+Enter` 保留换行。

## 调用链

- `textarea.onKeyDown`
  - `handleKeyDown`
  - `setHighlight`
  - `setTrigger(null)`
  - `selectReferenceCandidate(highlight)`
  - `selectCommandRow(highlight)`
  - `onSubmit()`

## 已知问题

- 键盘 navigation 规则与 `Composer.tsx` 的 UI 编排、引用选择、命令选择混在一起。
- `activeCount` 在 trigger 关闭时仍落到 `commandRows.length` 分支，含义不够清晰。
- `highlight` clamp 与 keydown 行为没有直接单元测试，只能通过完整组件路径间接覆盖。
- 后续如果要调整快捷键或候选列表行为，必须进入大组件修改。

## 上下游影响

- 上游：ADR 0015 的共享 Composer 键盘 navigation 机制。
- 下游：`MentionPopover` 的高亮行、引用候选选择、命令候选选择、消息提交。
- 不影响：候选 fetcher、kind 展示、引用选择规则、命令 rows 构建、后端上下文解析。

## 架构摩擦

当前键盘 navigation 是稳定规则，但实现藏在 `Composer.tsx` 内部。删除这段规则后，复杂度会在任何调用者中重新出现，说明它不是一次性 UI 细节，而是值得拥有 interface 的 module。抽出后可以提升 locality：快捷键规则集中维护，测试 surface 也更小。
