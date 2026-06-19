# 现状分析

## UA 参考实现

UA 原生 `FilterPanel.tsx` 提供节点类型、复杂度、Layer、边类别四组 checkbox，并在有 active filter 时显示 reset all。它的交互是轻量下拉面板，点击外部自动关闭。

## 本地实现

本地 `CardsFilterPanel.tsx` 已经有同样四组过滤项，并且通过 `useCardsFilters` 维护 `CardsFilterState`。过滤状态进入 `cardsVisibleGraph` 后影响可见节点和边。

## 问题

- 面板只显示 checkbox，不显示当前过滤摘要。
- 复杂图里某组过滤项被关掉后，用户需要逐项恢复。
- `Reset All` 是全局恢复，无法只恢复某一组。

## 影响范围

- `CardsFilterPanel.tsx`
- `useCardsFilters.ts`
- `locales.ts`
- 相关单元测试

