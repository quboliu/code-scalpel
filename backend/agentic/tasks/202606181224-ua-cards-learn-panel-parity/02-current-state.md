# 现状分析

## UA 原生实现

参考文件：

- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/LearnPanel.tsx`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/store.ts`

UA LearnPanel 的核心行为：

- 从 `graph.tour` 读取并按 `order` 排序。
- 无 tour 时显示空态。
- 未开始时显示 tour 标题、步数、开始按钮和步骤列表。
- 进行中时显示 header、进度条、步骤标题、Markdown 描述、language lesson、引用组件 pills、步骤 dots 和 Prev / Next / Finish。
- 引用组件点击调用 `selectNode`。
- store 的 tour step 不只是索引，还会维护 `tourHighlightedNodeIds` 并导航到对应 layer。

## 本地 Cards 现状

参考文件：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsLearnPanel.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTour.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSidebar.tsx`

当前行为：

- 直接用 `model.layers` 作为 tour steps。
- 无 tour 空态已存在。
- 未开始状态只有 intro 和 layer 列表。
- 进行中状态只有简单 progress、layer 统计和 Prev / Next。
- `goTourStep` 使用 modulo，`next` 在最后一步会循环到第一步。
- LearnPanel 没有引用组件 pills，也没有 Finish 语义。

## 可复用能力

- `CardsSidebar` 已持有 `onReveal(nodeId)`，可传给 LearnPanel。
- `useCardsTour` 已有独立 `tourHighlightedNodeIds`，可继续承载 layer 高亮。
- Locale 已有 learnPanel 基础字段。
- CSS 已有 learn panel、tour list、progress 和按钮基础样式。

## 已知差距

- 缺少结构化 tour step 派生层。
- 缺少 language/concept lesson。
- 缺少 referenced components。
- 缺少 dots 跳步。
- 缺少最后一步 Finish。
