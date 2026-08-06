# 现状分析

## 当前实现位置

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts`
  - 管理 `selectedNodeId`、`activeLayerId`、`activePackageId`、`nodeHistory: string[]`。
  - `focusProjectNode(nodeId)` 会把任意 node id 放进 project overview context。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsNavigationHistory.ts`
  - `CardsNavigationContext` 只有 structural layer/package/selected node。
  - history push/pop 只保存 node id。
- `CardsGraphView.tsx`
  - `graphViewMode` 是组件本地 state。
  - 清理 selection 的 effect 会按当前 mode 判断 visible structural node / knowledge node / domain node。

## 已知问题

1. History 不知道 active view。Knowledge 或 Domain node id 被压入 history 后，history strip 会按 structural resolver 描述，可能变成 project overview。
2. 切换 active view 时没有统一规则。`graphViewMode` 和 navigation state 分离，后续 search/detail/export 很容易各自补逻辑。
3. Domain native selection 目前只能高亮画布节点，sidebar 没有 domain detail；本切片不做 panel，但要避免把该 selection 错当 structural selection。
4. `focusProjectNode` 名称和语义偏 structural，但已被 Knowledge 点击复用。

## 调用链

```text
CardsGraphView
  -> useCardsNavigation(model)
  -> CardsHeader.onGraphViewModeChange(setGraphViewMode)
  -> CardsSearchBar.onReveal(...)
  -> CardsSidebar.onReveal(...)
  -> CardsGraphCanvas / CardsDomainGraphCanvas / CardsKnowledgeGraphCanvas
```

