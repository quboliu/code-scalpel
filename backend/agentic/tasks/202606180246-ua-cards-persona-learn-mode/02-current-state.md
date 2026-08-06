# 02 现状分析

## UA 参考实现

参考路径：

- `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/App.tsx`
- `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/PersonaSelector.tsx`
- `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/LearnPanel.tsx`
- `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/store.ts`

关键行为：

- `persona` 类型为 `non-technical | junior | experienced`。
- `PersonaSelector` 在顶部切换 persona。
- `isLearnMode = tourActive || persona === "junior"`。
- 右侧 `infoSidebarContent` 中，`selectedNodeId` 优先显示 `NodeInfo`；Learn 模式会显示 `LearnPanel`；普通空闲状态显示 `ProjectOverview`。
- `LearnPanel` 有三态：无 tour、未开始 tour、tour active；active 状态包含进度、说明、引用节点、上一/下一步和结束。

## 当前 Cards 实现

关键文件：

- `CardsGraphView.tsx`
- `CardsHeader.tsx`
- `CardsSidebar.tsx`
- `CardsProjectOverviewPanel.tsx`
- `useCardsTour.ts`
- `locales.ts`

当前行为：

- 顶部已有“概览 / 学习 / 深入”按钮。
- “学习”按钮调用 `onLearn(tourIndex)`，实际触发 `goTourStep`，会启动 tour。
- “深入”按钮调用 `fitView`，没有持久 persona 状态。
- Header active 态来自 `tourActive` 或 `activePackage`，不是显式 persona。
- 侧栏 tab 目前为 `info | files | trail`。
- 没有独立 Learn panel；ProjectOverviewPanel 同时包含概览统计、tour 启动和 layer 列表。

## 问题

- “学习”不是一种可停留阅读模式，而是直接变成 tour 操作。
- 右侧侧栏没有 UA 式 LearnPanel 的模式化表达。
- “深入”没有状态，用户无法知道当前是否处于深度阅读姿态。
- ProjectOverviewPanel 职责过宽，既承担统计概览，又承担 tour 导览入口。

## 可复用能力

- `useCardsTour` 已有 `tourActive`、`tourIndex`、`goTourStep`、`endTour`。
- `ProjectOverviewPanel` 已能列出 layer 和 top connected。
- `CardsSidebar` 已有 tab 架构，适合接入 mode。
- `CardsGraphCanvas` 已能展示 tour floating 控件。

## 约束

- 保持选中节点时 Info 优先，避免 Learn panel 遮蔽具体节点信息。
- 不引入后端数据。
- 保留现有三段按钮位置和中英文。
