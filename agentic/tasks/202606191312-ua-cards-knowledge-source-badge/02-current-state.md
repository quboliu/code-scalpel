# 02 现状分析

## 1. 当前实现

- `CardsGraphPage.tsx`
  - `fetchOptionalCardsUaKnowledgeGraph` 返回 `status/graph/diagnostics/endpoint`。
  - 页面只保存 `nativeKnowledgeGraph` 与 `knowledgeSourceIssues`。
- `CardsGraphView.tsx`
  - `knowledgeGraph = nativeKnowledgeGraph ?? buildCardsKnowledgeGraph(model)`。
  - 用户无法分辨当前 `knowledgeGraph` 是 native 还是 projected fallback。
- `cardsUaKnowledgeSourceDiagnosticsToIssues`
  - missing/no content/not implemented 不进入 warning。
  - invalid/request error 会进入 warning。

## 2. 问题根因

source status 在 page 层被丢弃，只保留 graph 与 issues；View 层没有 provenance model，也没有 UI 表达来源。

## 3. 与 UA 对标差距

UA 原生知识图谱强调当前 knowledge producer 的产物。Cards 虽然已经接入 native API，但缺少 source provenance，让 fallback 行为不透明。

## 4. 可用基础

- `CardsUaKnowledgeSourceStatus` 已存在。
- `CardsKnowledgeGraph.stats` 已有 nodes/edges/communities。
- 现有 `domainModeBadge` 可作为视觉参考。

## 5. 结论

应把 source status 作为显式 prop 透传到 `CardsGraphView`，并在 Knowledge canvas 中渲染轻量 badge。
