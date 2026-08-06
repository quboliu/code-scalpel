# 现状分析

## 当前实现位置

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSearchBar.tsx`
  - 展示搜索输入框、Fuzzy / Semantic 切换按钮、结果 dropdown。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsSearch.ts`
  - 保存 `query`、`searchMode`、`searchOpen`。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
  - 计算 `q`、`searchHits`、`searchResults`，但未把 `searchMode` 传入搜索函数。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph.ts`
  - `buildSearchHits` 与 `buildSearchResults` 当前只做 lower-case `includes` 文本匹配。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`
  - 文案说明当前搜索是 local text search。

## UA 对照

UA `SearchBar.tsx` 有 Fuzzy / Semantic 两个按钮。UA `store.ts` 的 `setSearchQuery` 中有明确注释：当前两种模式都使用 fuzzy engine，后续 embeddings 可用时 Semantic 才会切到 `SemanticSearchEngine`。

## 已知问题

- 本地 `searchMode` 没有进入搜索计算，Semantic 按钮目前只是视觉状态。
- 搜索结果与画布高亮只看同一套文本 includes 逻辑，无法表达图谱上下文相关性。
- 当前结果数最多 5 个，与 UA dropdown 形态一致，但如果 Semantic 扩展上下文，仍要保持结果可控。

## 上下游影响

- 上游：Cards 图谱模型已经包含 layer / package / file / symbol / relation 基础数据，足够构造本地语义上下文。
- 下游：`CardsSearchBar`、画布节点的 `isSearchHit` 状态、`revealSelection` 跳转会消费搜索结果。
