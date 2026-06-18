# 03 方案设计

## 最终方案

- 在 `cardsNavigationHistory.ts` 增加：
  - `jumpCardsNavigationHistory(history, index)`：跳到指定历史项并截断后续历史。
  - `describeCardsNavigationContext(context, model, locale)`：把上下文解析成标题、类型、详情。
- `useCardsNavigation` 增加：
  - `goHistoryIndex(index)`
  - `navigationContext`
- 新增 `CardsNavigationHistoryStrip.tsx`：
  - 显示 Back 按钮。
  - 显示最近 3 个历史项。
  - 显示当前上下文。
  - 每个历史项可点击，点击后调用 `goHistoryIndex`。
- `CardsSidebar` 在 Info tab 顶部渲染该 strip。

## 交互规则

- 无历史时不渲染。
- 最多显示最近 3 个历史项，和 UA 对齐。
- 当前上下文只显示，不可点击。
- 点击历史项时不新增历史记录，只回到历史中已有上下文。

## 验证方案

- 单测覆盖 `jumpCardsNavigationHistory` 和上下文描述。
- 前端构建通过。
- 真实浏览器验证：进入 layer -> package -> file 后，侧栏出现历史条；点击第一个历史项可回 overview，Console errors 为 0。
