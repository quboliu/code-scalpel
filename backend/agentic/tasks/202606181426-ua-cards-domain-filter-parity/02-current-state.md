# 现状分析

## 本地结构视图筛选

参考文件：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsFilters.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader.tsx`

当前结构视图中：

- `isNodeAllowedByFilters` 处理 package/file/symbol、complexity、layerIds。
- `isEdgeAllowedByFilters` 处理 edge category。
- `CardsGraphView` 使用这些函数过滤结构图的 nodes/edges。

## 本地领域视图

参考文件：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainElkLayout.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDomainGraphCanvas.tsx`

当前领域视图中：

- `buildCardsDomainOverview` 根据 layer 生成 domain 节点，并根据 relation 聚合跨 layer 边。
- `buildCardsDomainDetail` 根据 package 生成 flow 节点，根据 file 生成 step 节点。
- `CardsDomainGraphCanvas` 构建 slice 后直接交给 ELK 布局。
- 领域视图没有消费 `CardsFilterState`。

## UA 参考

UA header 在 domain mode 下保留全局 node type filter，但隐藏结构视图专属 detail-level 控件。UA domain graph 本身由 domain/flow/step 构成，渲染通过 `DomainGraphView` 读取当前 domain graph 和 active domain。

## 问题

- 当前 Cards 的筛选控件在领域模式下容易让用户产生无效操作感。
- 领域视图和结构视图共享 header，但行为不一致。
- 对标 UA 的过程中，domain mode 的过滤联动还缺一层。
