# 02 现状分析

## 文档信息

- Task ID: 202606192255-ua-cards-native-domain-detail-panels
- 需求标题: UA Cards Native Domain 详情 Panel 补全
- 日期: 2026-06-19
- 负责人: Worker B / Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsGraphView.tsx` | 维护 view mode 与 sidebar/canvas 接线 | 是，最小接入 |
| `CardsSidebar.tsx` | 选择 info/files/trail 以及 panel 优先级 | 是 |
| `cardsDomainGraph.ts` | Domain graph 类型和索引 | 是，保留 metadata/source |
| `cardsUaDomainAdapter.ts` | UA native domain payload 投影 | 是，保留 `domainMeta` / source |
| `CardsKnowledgeInfoPanel.tsx` | Knowledge 详情 panel | 不改，只由 sidebar 改接线 |
| `locales.ts` | Cards 文案 | 是 |
| `web/app/src/__tests__/codesets/*` | focused tests | 是 |

## 2. 当前数据流 / 调用链

```text
Domain node click
  -> CardsDomainGraphCanvas.handleSelect
  -> CardsGraphView.revealNodeWithDetail
  -> selectedNodeId / selectedSelection
  -> CardsSidebar
```

当前问题是 native domain node 只有 `selectedNodeId`，sidebar 不接 `domainSelection`，因此无法展示 Domain 专属 panel。

```text
Knowledge relation click
  -> CardsKnowledgeInfoPanel.onReveal
  -> CardsSidebar.onReveal
  -> CardsGraphView.revealNodeWithDetail
```

当前风险是 knowledge relation 目标若能被 structural model 识别，`revealNodeWithDetail` 会走 structural reveal，不保证留在 knowledge view。

## 3. 当前实现机制

- `CardsSidebar` 优先级为 structural selection、knowledge selection、learn/deepDive/overview。
- `CardsGraphView` 已能在 knowledge view 通过 `knowledgeSelection` 找到 selected knowledge node。
- `CardsGraphView` 对 domain view 只判断 `domainGraph?.nodeById.has(selectedNodeId)` 避免清空 selection，但没有导出 selected domain node 给 sidebar。
- `CardsDomainNodeData` 当前缺少 panel 友好的 `metadata` / `source` 字段；UA adapter 会读取部分 `domainMeta`，但未完整保留。

## 4. 已知问题

- Native domain / flow / step 点击后没有完整信息框。
- `DomainNodeDetails` 中的 entities、businessRules、crossDomainInteractions、entryPoint、source file 等语义没有在 Code Scalpel panel 中呈现。
- Knowledge relation 点击复用 generic reveal，存在跳错语义的风险。

## 5. 上下游影响

- 上游依赖 native domain graph payload 的 `domainMeta`、`filePath`、`lineRange`。
- 下游只影响 sidebar 展示和 relation 点击回调，不改变 API 和持久化。

## 6. 现状结论

- 当前方案不满足 native domain 详情 parity。
- 主要缺口是 `domainSelection`、Domain panel、metadata/source 保留、knowledge reveal 专用回调。
- 可以用最小 GraphView 接线实现。
