# 设计方案

## 候选方案

### 方案 A：继续 CSS 改造桌面 Header

改动少，但本质仍然是桌面结构的移动端变形，后续维护成本高。

### 方案 B：新增 CardsMobileControls 独立组件

新增移动端 drawer 内容组件，只复用底层状态和小组件，不复用桌面 Header。结构对齐 UA `MobileDrawer`，同时避免动现有移动 shell。

### 方案 C：完整照搬 UA MobileDrawer 源码

视觉更接近，但 UA 使用 Zustand、Tailwind 和自身 graph schema，直接搬会引入大量适配层。

## 最终方案

采用方案 B。

## 变更点

- 新增 `CardsMobileControls.tsx`
  - 分区：Role、View、Diff、Node Types、Layers、Tools、Preferences。
  - 复用 `CardsDiffToggle`、`CardsFilterPanel`、`CardsExportMenu`、`CardsThemeMenu`、`CardsLayerLegend`。
  - 使用现有 props 和 handler，不新增状态真源。
- 修改 `CardsGraphView.tsx`
  - 移动端 drawer 不再传 `headerNode`，改传 `CardsMobileControls`。
- 修改 `cards.module.css`
  - 删除或弱化 `.mobileDrawerControls .header` 这类桌面 Header 适配规则。
  - 增加移动控制面板分区、按钮和工具组样式。
- 修改 `locales.ts`
  - 增加移动 drawer 分区文案。
- 新增测试
  - 验证 `CardsMobileControls` 渲染分区和触发关键 handler。

## 兼容性

- 桌面 Header 不变。
- 移动 shell、底部 tab 和 pane 保持挂载逻辑不变。
- 原组件的交互状态仍由 `CardsGraphView` 统一提供。

## 回滚方案

回滚本任务 commit 即恢复原 mobile drawer 使用桌面 Header 的行为。

## 验证方案

- Vitest 组件测试。
- `npx tsc --noEmit`。
- `npm run lint`。
- `npm run build`。
- 部署 3000。
- 用 390x844 viewport 打开 Cards，验证 drawer 分区、tab 和 console error。
