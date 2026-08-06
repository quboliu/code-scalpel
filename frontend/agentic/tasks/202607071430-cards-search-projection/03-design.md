# 03 方案设计

- **task-id**：202607071430-cards-search-projection

## 选定方案

新增 `lib/cardsSearchProjection.ts`：

- 输入：当前 view mode、结构模型、locale、query、search mode、当前结构图 slice、可见结构节点、active layer/package、knowledge graph、domain graph；
- 输出：normalized query、当前 dropdown results、结构图结果、结构图 hit IDs、container hit counts、知识图 hit IDs、领域图结果；
- 内部继续复用既有 adapter：
  - `buildSearchResults` / `buildSearchHits`;
  - `buildCardsKnowledgeSearchResults` / `buildCardsKnowledgeSearchHits`;
  - `buildCardsDomainSearchResults`;
  - `propagateCardsContainerSearchHits`。

## 取舍

- 先做纯函数 module，不引入 Zustand store；因为目前只有一个 adapter，强行升状态真源会扩大 interface；
- 不改变 limit：结构图仍用完整 limit 生成候选，再给 dropdown 截取前 5；
- 不改变 container 搜索投影：layer detail 下继续把 raw hits 传播到 container。

## 验证

1. `npm run typecheck`；
2. `npx vitest run src/__tests__/codesets/ua-cards-search-mode.test.ts src/__tests__/codesets/ua-cards-domain-search.test.ts src/__tests__/codesets/ua-cards-knowledge-search.test.ts src/__tests__/codesets/ua-cards-parity-smoke.test.tsx`；
3. `npx vitest run src/__tests__/codesets/ua-cards-*.test.ts src/__tests__/codesets/ua-cards-*.test.tsx`；
4. `npm run test`。
