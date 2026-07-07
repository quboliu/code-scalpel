# Cards Structural Projection 设计

## 方案

新增 `lib/cardsStructuralProjection.ts`：

- 输入：当前 structural slice nodes/edges、model、locale、filters、detail expanded file ids、focus/search/path/diff/tour 状态。
- 输出：
  - `visibleNodeIds`
  - `focusedNodeVisible`
  - `viewNodes`
  - `viewEdges`
  - `pathFinderCandidates`
  - `nodes`
  - `edges`
  - `selectedEdgeCount`

## GraphView 接入

- 保留 GraphView 对 cross-mode selection validity 的 effect，但其 structural 分支只读 `projection.visibleNodeIds`。
- PathFinder structural source 继续使用 projection 的 `pathFinderCandidates` / `viewEdges`。
- GraphCanvas 直接消费 projection 的 final `nodes` / `edges`。

## 不做

- 不移动 knowledge/domain projection。
- 不改变 `cardsVisibleGraph.ts` 底层 helper。
- 不改 CSS 和 DOM。

## 回滚

回退新增 projection Module、测试和 GraphView 接入即可恢复当前 inline projection。
