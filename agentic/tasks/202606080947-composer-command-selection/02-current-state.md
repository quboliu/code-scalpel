# 现状分析

## 当前实现位置

Composer 的 `/` 命令相关逻辑分散在几个 Module 中：

- `web/app/src/components/composer/useCommands.ts`
  - 从表面注入的 registry 与后端 Skill 列表生成 `commandRows`。
  - 解析当前已装载命令的展示标签。
- `web/app/src/components/composer/commandGroups.ts`
  - 负责 `/` 命令行的过滤、分组、排序。
- `web/app/src/components/composer/Composer.tsx`
  - 仍直接持有 `armCommand(row)` 和 `selectCommandRow(index)`。
  - 负责把命令选择结果转换为 `ComposerCommand`。

## 关键路径

1. 用户在 Composer 中输入 `/`。
2. `useComposerOverlayState` 检测触发状态。
3. `useCommands` 返回 `commandRows`。
4. `MentionPopover` 展示命令行。
5. 用户点击命令或键盘确认。
6. `Composer.tsx` 内部 `selectCommandRow(index)` 找到对应 `CommandRow`。
7. `armCommand(row)`：
   - 调用 `stripTriggerFragment()` 移除 `/xxx` 文本片段。
   - 调用 `closeTrigger()` 关闭浮层。
   - 若 `row.source === 'builtin'`，查找 `registry.commands`，执行 `cfg?.run?.()`。
   - 若 `run()` 返回 `true`，不落模式 chip。
   - 否则调用 `onCommandChange({ builtin: cfg?.builtin })`。
   - 若来源是 Skill，调用 `onCommandChange({ skillSlug })`。

## 已知问题

- `Composer.tsx` 仍承担命令业务规则，不只是渲染与接线。
- 命令选择没有自己的测试面；现有测试主要覆盖 `useCommands` 的候选生成与标签解析。
- `@` 引用选择已经有 `useReferenceSelection`，但 `/` 命令选择没有对等 Module，架构不一致。

## 上下游影响

- 上游：
  - `useCommands` 提供 `CommandRow[]`。
  - 每个表面的 `ComposerRegistry.commands` 提供内置命令配置。
- 下游：
  - 父级通过 `onCommandChange` 接收当前 turn 的 `ComposerCommand`。
  - `CommandChip` 根据 `commandLabel` 展示模式 chip。
  - 发送路径继续发送结构化 command，供后端解析。

## 结论

这是一处适合小切片收敛的 Module seam。抽出后，`Composer.tsx` 可以继续瘦身，命令选择规则也能被单独测试；但不应改动命令候选生成或后端解析，以免扩大本次重构范围。
