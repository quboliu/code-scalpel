# 02 现状分析

## 文档信息

- Task ID: 202606191109-ua-cards-knowledge-panel-relations
- 需求标题: Cards Knowledge/Info 面板展示 UA 风格关系
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsKnowledgeInfoPanel.tsx` | Knowledge/Info 面板主体 | 是 |
| `CardsSidebar.tsx` | 向知识面板传递 selection 与回调 | 是 |
| `CardsGraphView.tsx` | 持有当前 `knowledgeGraph` | 是 |
| `cardsKnowledgeGraph.ts` | knowledge node/edge 类型与 graph 结构 | 只读依赖 |
| `cardsUaGraphTypes.ts` | UA knowledge meta 已定义 wikilinks/backlinks | 不改 |
| `locales.ts` | knowledge panel 文案 | 是 |
| `cards.module.css` | 面板关系列表样式 | 是 |
| `ua-cards-knowledge-info-panel.test.tsx` | 面板组件测试 | 是 |

## 2. 当前数据流 / 调用链

```text
用户选中 knowledge graph 节点
  -> CardsGraphView 得到 CardsKnowledgeNode
  -> CardsSidebar 根据 persona/tab 渲染 CardsKnowledgeInfoPanel
  -> CardsKnowledgeInfoPanel 只消费 node 自身字段与 meta
```

- `CardsSidebar` 已持有 `model`、`knowledgeSelection` 与 `onReveal`，但传给 `CardsKnowledgeInfoPanel` 的 props 只有 `node` 和 `locale`。
- `CardsKnowledgeInfoPanel` 展示标题、指标、摘要、摘录、metadata 和 tags。
- `CardsKnowledgeGraph` 已有 `edges`、`nodeById`、`adjacencyByNode`、`edgeIdsByNode`，但面板没有拿到 graph。
- UA 类型 `CardsUaKnowledgeMeta` 已定义 `wikilinks?: string[]` 与 `backlinks?: string[]`。

## 3. 当前实现机制

- `cardsUaKnowledgeAdapter` 已按 UA edge direction 投影 source/target，并计算 `inDegree/outDegree`。
- `labelForKnowledgeEdge` 使用 edge description 或 type 文本。
- graph 构造会过滤 dangling edge 和 self-loop edge。
- display helper 会清理 `/tmp/.../source` 路径前缀，避免泄露临时路径。

## 4. 已知问题

- 面板不展示出链/入链明细。
- meta 中 `wikilinks/backlinks` 没有 UI 消费。
- 点击面板关系无法触发 reveal/select。
- 无关系时没有专门关系空态。

## 5. 上下游影响

- 上游依赖 native UA graph edges 或 node meta 提供真实关系。
- 下游只影响 Sidebar info 面板；learn mode 下知识面板和 learn panel stack 仍保持原布局。

## 6. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 缺少 relation view model、面板分组渲染和 reveal 回调传递。
- 后续设计重点: 在现有 graph/meta 数据上做稳定适配，避免扩大到 container、文件面板或后端。
