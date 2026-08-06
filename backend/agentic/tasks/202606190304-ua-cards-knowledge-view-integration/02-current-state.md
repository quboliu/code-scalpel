# 现状分析

## 当前实现位置

- Cards 主视图：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- 桌面 Header：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader.tsx`
- 移动控制抽屉：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsMobileControls.tsx`
- 视图类型：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes.ts`
- i18n：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`
- KnowledgeGraph 原型：
  - `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph.ts`
  - `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeForceLayout.ts`
  - `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsKnowledgeGraphCanvas.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsKnowledgeNodes.tsx`

## 关键路径

1. `CardsGraphView` 使用 `domainViewMode` state 控制主画布。
2. 当前类型 `CardsDomainViewMode = 'structural' | 'domain'`。
3. Header 与移动抽屉只提供两个按钮：结构和领域。
4. `CardsGraphView` 当前按 `domainViewMode === 'domain'` 渲染 `CardsDomainGraphCanvas`，否则渲染结构视图 `CardsGraphCanvas`。
5. `CardsKnowledgeGraphCanvas` 已能接收 nodes、edges、selection、onSelect，并输出 SVG。
6. `buildCardsKnowledgeGraph(model)` 已能从 `CardsGraphModel` 投影出知识图。

## 已知问题

- KnowledgeGraph 原型没有用户入口，无法在真实 Cards 页面验证。
- `locale.common` 只有 `structural` 和 `domain`，没有 `knowledge`。
- 移动抽屉测试的回调类型仍是 `'structural' | 'domain'`。
- 视图模式命名仍叫 `CardsDomainViewMode`，语义已经不再只服务 domain。

## 上下游影响

- 上游：现有 Cards 模型构建链路无需变更。
- 下游：Header、移动抽屉、主画布、测试会感知第三种 mode。
- 部署：仅前端构建和 3000 容器更新。

## 子代理并行调查

已派子代理读取 `agentic/references/understand-anything`，核对 UA 原生 KnowledgeGraph 入口、状态和交互方式。主线实现不等待该调查才能完成当前投影式入口，但合并前会根据反馈补齐必要对齐点。
