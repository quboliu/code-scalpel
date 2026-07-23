# T8-K 审计返修二：非圈选卡 aria-label 回归

全量 gate 已真实复现一项由覆盖层重构引入的功能回归；请只修此问题，完成后停止。

## 可复现证据

`npm run gate` 的全量 Vitest 在以下既有回归钉子失败：

`src/__tests__/paradigms/paradigm-list-uiux.test.tsx > #3 选择模式：peek 契约保持…`

失败断言：非选择模式找不到 `getByRole('button', { name: 'Open paradigm Alpha' })`。渲染结果中的 action 错误变成了 `Select Alpha to fuse`。

## 根因

`ParadigmShelfCard` 覆盖层重构将 label 合并为：

```ts
const ariaLabel = selectAriaLabel ?? t('paradigms.shelf.open', { title: paradigm.title })
```

但父页面始终传入 `selectAriaLabel`，只是 `onSelect` 在非圈选模式为 `undefined`。旧实现仅在 `onSelect` 存在时使用 `selectAriaLabel`；默认模式必须始终使用 `paradigms.shelf.open`，并打开 peek。

## 必须恢复的语义

- `onSelect` **不存在**：覆盖层 `aria-label` 必须是 `t('paradigms.shelf.open', { title })`；点击仍调用 `openParadigm(id)`。
- `onSelect` **存在**：才使用 `selectAriaLabel ?? openLabel`，点击调用 `onSelect`。
- 保留上轮覆盖层根治：disclosure 原生 button、无 action ancestor、无事件 workaround。

## 允许写入（严格）

- `src/components/paradigms/ParadigmShelfCard.tsx`
- `src/__tests__/components/paradigm-shelf-card-uiux.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8k-paradigm-cards-implementation.md`

不得改 page、既有 `paradigm-list-uiux.test.tsx`、其它组件、messages、配置、commands。补一条本组件测试：即使提供 `selectAriaLabel` 但不提供 `onSelect`，可访问名称仍是 open label 且点击打开 peek；picker 模式仍使用 select label。不要运行任何命令或使用 subagent。
