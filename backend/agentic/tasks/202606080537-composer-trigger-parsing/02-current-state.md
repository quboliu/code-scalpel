# 现状分析

## 当前实现位置

- `web/app/src/components/composer/Composer.tsx`
  - 定义本地 `Trigger` 类型。
  - `refreshTrigger(text, caret)` 在组件内扫描 `@` / `/`。
  - `stripTriggerFragment()` 在组件内根据 `trigger.start` 与当前 caret 删除触发片段。
  - `handleChange` 调用 `refreshTrigger`。
  - `confirmReference` 与 `armCommand` 调用 `stripTriggerFragment` 后关闭候选浮层。

## 关键路径

1. 用户在 textarea 输入文本。
2. `handleChange` 读取新文本与 `selectionStart`。
3. `refreshTrigger` 找到光标前最后一个 `@` 或 `/`。
4. 如果触发符前不是行首或空白，则关闭浮层。
5. 如果触发片段包含空白或 `,，。;；`，则关闭浮层。
6. 触发有效时，`trigger` 驱动 `useCandidates` 或 `useCommands` 查询候选。
7. 用户确认候选后，`stripTriggerFragment` 从正文删除 `@xxx` 或 `/xxx`，结构化引用或命令 chip 留在外部状态。

## 调用链

- `Composer.handleChange`
  - `refreshTrigger`
  - `setTrigger`
- `Composer.confirmReference`
  - `onReferencesChange`
  - `stripTriggerFragment`
  - `setTrigger(null)`
- `Composer.armCommand`
  - `stripTriggerFragment`
  - `setTrigger(null)`
  - 内置命令立即执行或 skill 命令落 chip

## 已知问题

- 触发解析规则隐藏在 `Composer.tsx` 内部，测试只能通过 UI 事件间接覆盖。
- `Trigger` 类型为组件私有，后续其它 hook 或 helper 无法复用同一规则。
- 删除触发片段的字符串运算与 DOM focus/selection 副作用混在一个 callback 里，逻辑部分不便单独验证。

## 上下游影响

- 上游：ADR 0015 规定的 Composer `@` / `/` 语义。
- 下游：`MentionPopover` 是否打开、`useCandidates` / `useCommands` 查询参数、确认候选后 textarea 的剩余正文。
- 不影响：后端 composer API、Skill seed、候选 catalog、引用 kind 展示、托盘展示。

## 架构摩擦

这里的 module 仍偏浅：`Composer.tsx` 同时处理 UI、键盘导航、候选选择、命令状态和触发解析。触发解析本身有稳定输入输出，抽成纯 module 后，interface 可以更小，implementation 保留所有边界规则，提升 locality 和测试 leverage。
