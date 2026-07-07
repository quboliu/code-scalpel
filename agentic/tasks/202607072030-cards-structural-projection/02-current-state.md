# Cards Structural Projection 现状

## 已有底层 helper

- `cardsVisibleGraph.ts`：filter、edge projection、focus、selection adjacency、edge decoration。
- `cardsNodeLocalization.ts`：节点文案本地化。
- `cardsDetailLevel.ts`：detail level 与 function symbol 判断。

## GraphView 当前负担

- 自行构建 `baseNodes`；
- 自行推导 `visibleNodeIds`；
- 自行过滤/投影 edges；
- 自行运行 focus mode；
- 自行计算 selection adjacency；
- 自行叠加 search/path/tour/diff 状态；
- 下游还要用 `viewNodes` / `viewEdges` / `selectionEdges` / `visibleNodeIds`。

## 判断

这些步骤是同一条 structural projection 流水线。删除一个集中 Module 后，顺序约束会重新散回 GraphView，因此该 Module 有足够 depth。
