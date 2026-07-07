# Cards Tooling 现状

## Theme

- `useCardsTheme.ts` 同时声明类型、preset 数据、localStorage 解析和 React 状态。
- `cardsThemeEngine.ts` 从组件 hook 反向 import 类型，形成 `lib -> components` 依赖。

## Keyboard

- `cardsShortcutRegistry.ts` 已有 shortcut 定义和 match helper。
- `useCardsKeyboardShortcuts.ts` 仍保留长 if-chain，匹配和调度混在一起。

## Export

- `CardsExportMenu.tsx` 每个导出按钮重复渲染结构。
- diff markdown 导出可见性直接写在组件条件里。

## Diff

- `cardsDiffOverlay.ts` 负责文件解析和影响分析。
- `CardsDiffToggle.tsx` 自己推导 hasDiff / active / legend 状态。

## 约束

- 这是前端架构收敛，不是视觉改版。
- 必须保持现有测试路径和 data-testid。

