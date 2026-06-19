# 现状分析

## UA 参考实现

参考路径：

```text
agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/MobileLayout.tsx
agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/MobileDrawer.tsx
agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/MobileBottomNav.tsx
```

UA 移动端结构：

- `MobileLayout` 负责顶部栏、搜索、warning、Graph / Info / Files 三个保持挂载的 pane、底部导航、drawer、modal。
- `MobileDrawer` 是独立控制面板，包含 role、view、diff overlay、node types、layers、tools 等分区。
- Drawer 打开时 body scroll lock，Esc 可关闭，点击背景关闭。

## 当前 Cards 实现

- `CardsMobileDashboardShell.tsx` 已经有接近 UA 的移动壳：
  - 顶部菜单 + 标题 + 搜索按钮。
  - Graph / Info / Files 三个 pane。
  - 底部 tab。
  - Drawer 容器与 body scroll lock。
- `CardsGraphView.tsx` 在 mobile props 中传入：

```tsx
drawer: <div className={styles.mobileDrawerControls}>{headerNode}</div>
```

- `cards.module.css` 用 `.mobileDrawerControls .header` 等选择器把桌面 Header 改成竖向布局，并隐藏 brand / spacer。

## 问题

- 移动 drawer 不是独立控制面板，而是桌面 Header 的 CSS 变形。
- 控件顺序由桌面 Header 决定，不符合移动端任务分区。
- 后续 UA 功能继续加到 Header 时，会自动污染移动 drawer。
- CSS 覆盖成本会继续增长。

## 可复用能力

- `CardsDiffToggle` 已有差异来源输入和开关。
- `CardsFilterPanel`、`CardsExportMenu`、`CardsThemeMenu` 都是独立组件。
- `CardsLayerLegend` 可复用层图例。
- `CardsHeader` 已有 persona、domain mode、locale、help、path 等 handler。
