# 02 现状分析

## 文档信息

- Task ID: 202606180043-ua-cards-relationship-panel
- 需求标题: Cards 选中详情加入一跳关系说明
- 日期: 2026-06-18
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsSelectionInfoPanel.tsx` | 选中节点详情 | 是 |
| `cardsModel.ts` | Cards graph model、relations、edges | 否 |
| `cardsVisibleGraph.ts` | 可见边、筛选、邻接 | 否 |
| `cards.module.css` | 面板、列表、关系样式 | 可能 |

## 2. 当前数据流 / 调用链

```text
CardsGraphView
  -> CardsSidebar
  -> InfoPanel(selection, model, onPick)
  -> selection.kind 分支展示基础指标
```

## 3. 当前实现机制

- symbol 详情中展示 incoming/outgoing 两个列表。
- file/package/layer 详情缺少统一关系说明。
- `CardsGraphModel` 中每个 slice 的边带有 `relType/sourceEntity/targetEntity/scope/kind`。
- `CardsGraphModel.relations` 是 symbol 级原始关系。

## 4. 已知问题

- 没有统一 Relationship Info Panel。
- 关系说明没有解释 “A 通过 relType 指向 B”。
- 旧 `RelationList` 只适合 symbol，不适合 file/package/layer。

## 5. 上下游影响

- 上游: Cards model 的现有边和 relation。
- 下游: 后续 LLM 解释、路径详情、Road Network 高亮。

## 6. 现状结论

当前数据足够做一跳关系说明。应先做纯前端展示层，不改变后端和底图边逻辑。
