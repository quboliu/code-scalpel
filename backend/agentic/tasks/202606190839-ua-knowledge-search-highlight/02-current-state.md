# 现状分析

## UA 源码现状

参考路径：`agentic/references/understand-anything`。

关键文件：

- `understand-anything-plugin/packages/core/src/search.ts`
- `understand-anything-plugin/packages/dashboard/src/store.ts`
- `understand-anything-plugin/packages/dashboard/src/components/SearchBar.tsx`
- `understand-anything-plugin/packages/dashboard/src/components/KnowledgeGraphView.tsx`
- `understand-anything-plugin/packages/dashboard/src/components/GraphView.tsx`

UA 的模式：

- `SearchEngine` 基于 Fuse.js，输入 `GraphNode[]`，返回 `{ nodeId, score }`。
- `store.ts` 维护 `searchQuery/searchResults/searchMode/searchEngine`。
- `SearchBar.tsx` 只负责输入、显示 top 5、点击后调用 `navigateToNodeInLayer`。
- `KnowledgeGraphView.tsx` 把 `searchResults` 转成 `Map<nodeId, score>`，节点数据上带 `isHighlighted/searchScore`。
- 结构图 overview 会统计每个 layer 的搜索命中数，详情图会把 search 命中、选中、邻居、tour 高亮叠加到节点数据。

## 本仓现状

关键文件：

- `CardsSearchBar.tsx`
- `useCardsSearch.ts`
- `cardsVisibleGraph.ts`
- `CardsGraphView.tsx`
- `CardsKnowledgeGraphCanvas.tsx`
- `cardsKnowledgeGraph.ts`
- `cardsViewTypes.ts`

本仓结构图已有：

- `useCardsSearch()` 维护 query、mode、open。
- `buildSearchHits(model, query, nodes, mode)` 为结构图生成当前视图命中集合。
- `buildSearchResults(model, query, locale, mode)` 为结构图生成下拉结果。
- `CardsGraphView` 把 search hit 写入 `CardsNodeData.isSearchHit`，并 dim 非命中节点。
- `CardsNodes` 使用 `styles.nodeSearchHit` 展示搜索高亮。

Knowledge 模式现状：

- `CardsKnowledgeGraphCanvas` 只接收 `nodes/edges/selection/onSelect`。
- `applyCardsKnowledgeSelection` 只处理选中节点、一跳邻居和一跳边。
- `CardsKnowledgeNodeCard` 没有 `isSearchHit/searchScore` 数据。
- `CardsSearchResult` 类型要求 `selection: CardsSelection`，Knowledge 节点没有结构图 `CardsSelection`，导致现有 SearchBar 无法直接返回 Knowledge 结果。

## 缺口

- 缺 Knowledge 专用 search candidate 与 scoring。
- 缺 Knowledge search hit 到 canvas 的数据通道。
- 缺 Knowledge search result 点击后的 reveal 逻辑。
- 缺 Knowledge 搜索高亮样式和测试。

## 约束

- 复用现有 SearchBar。
- 不引入后端 API 和第二事实源。
- 结构图搜索行为保持兼容。
