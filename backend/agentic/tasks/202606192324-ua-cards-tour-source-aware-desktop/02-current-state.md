# 02 现状分析

## 文档信息

- Task ID: 202606192324-ua-cards-tour-source-aware-desktop
- 需求标题: UA Cards Tour / Learn 桌面 source-aware parity
- 日期: 2026-06-19
- 负责人: Codex Worker G

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `CardsGraphView.tsx` 维护 `graphViewMode`，根据当前 source 选择 `activeTourSteps` 并传入 sidebar / Learn。
- 关键服务: `cardsTour.ts` 构建 structural / knowledge / domain tour steps；`useCardsTour.ts` 管理 tour active、index、highlight 与 focus。
- 关键页面: `CardsLearnPanel.tsx` 渲染桌面 Learn 空状态、tour list、active step、reference pills。
- 配置位置: `locales.ts` 提供 Learn 空状态、按钮和 step 文案。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTour.ts` | Tour 状态与步骤导航；当前 focus 回调只传 `nodeId` | 需要 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsTour.ts` | Tour / Learn 派生逻辑；当前 step / reference 未显式携带 source | 需要 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsLearnPanel.tsx` | Learn 桌面展示与操作入口；当前 reveal 只传 `nodeId` | 需要 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | Graph 视图与 tour focus 接线 | 少量接线 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSidebar.tsx` | 将 LearnPanel reveal props 透传 | 少量类型接线 |
| 相关 tests | 回归验证 | 需要 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户操作 Tour / Learn
  -> CardsGraphView active source 与 graph 数据
  -> cardsTour lib 派生 steps / references
  -> useCardsTour 管理 active step / focus
  -> CardsLearnPanel 展示 step、空状态与 reveal 操作
```

### 2.2 关键调用说明

- `CardsGraphView.tsx` 先构建 `structuralTourSteps`、`knowledgeTourSteps`、`domainTourSteps`，再按 `graphViewMode` 选择 `activeTourSteps`。
- 当前 `domainTourSteps` 在 `domainGraph` 缺失时返回 `structuralTourSteps`，这是静默 structural fallback。
- `useCardsTour(activeTourSteps, focusProjectNode)` 只知道当前 steps，不记录 steps 属于哪个 source；source 切换时若 `tourActive` 仍为 true，可能在新 source 上继续使用同一 index。
- `CardsLearnPanel` 的 reference click 调用 `onReveal(reference.nodeId)`，`CardsGraphView` 再用当前 reveal 函数解释裸 id。

## 3. 当前实现机制

### 3.1 功能行为

- UA 参考桌面 LearnPanel 从当前图的 `graph.tour` 派生 steps：无 tour 显示 no-tour 空状态；未启动时显示 step list；启动后显示进度、Markdown 描述、language lesson、referenced component pills、dots、prev/next/finish。
- UA 参考 store 的 tour 状态使用当前 graph 的 `tour`，不存在跨 source fallback；reference pill 选择当前 graph 的 node id。
- Code Scalpel 已有桌面 LearnPanel 形态与 UA 基本一致，但 multi-source 场景是本项目扩展，需要额外 source-aware 合同。

### 3.2 关键逻辑

- `buildCardsTourSteps` 从 structural `model.layers` 派生 tour。
- `buildCardsKnowledgeTourSteps` 从 `CardsKnowledgeGraph.tour` 中过滤存在的 knowledge nodes。
- `buildCardsDomainTourSteps` 从 `CardsDomainGraph.tour` 中过滤存在的 domain nodes。
- `useCardsTour` 用 `currentStep.nodeIds` 生成 `tourHighlightedNodeIds`，并把 `nodeIds[0]` 传给 focus 回调。

### 3.3 已有保护/约束

- Knowledge / domain tour builder 会过滤不存在的节点；空结果不会生成 step。
- `useCardsTour` 在 `stepCount === 0` 时会关闭 tour 并清空 focus。
- `CardsLearnPanel` 已有 no-tour 空状态。

## 4. 已知问题

- tour / highlight / reveal 当前核心回调只传裸 `nodeId`，在 source 切换或多 source 同名节点场景中可能跳错视图。
- `domainTourSteps` 缺失 native domain graph 时静默 fallback 到 structural steps，不符合"当前 source 无 tour 显示空状态"要求。
- `useCardsTour` 没有保存 tour source，source 切换时不能明确区分"旧 source 的 active tour"和"新 source 的 tour"。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards Graph 桌面 Tour / Learn。

### 5.2 相关接口

- 前端内部数据结构与组件 props。

### 5.3 相关配置

- locale 文案。

### 5.4 相关表结构 / 存储结构

- 不涉及。

## 6. 上下游影响

### 6.1 上游依赖

- Cards Graph active source 与 source-specific graph/tour 数据。
- UA 参考源码桌面行为。

### 6.2 下游影响

- Learn 面板显示、tour step 导航、graph focus/highlight、reference reveal。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: source-aware 合同缺失、domain 静默 structural fallback、source 切换时 tour 状态边界不明确、focused tests 不足。
- 后续设计重点: 将 source 作为 tour step / highlight / reveal 的一等字段；hook 接收 active source 并在 source 切换时清理旧 tour；当前 source 无 tour 时保持空状态。
