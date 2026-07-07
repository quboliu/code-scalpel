# Cards Structural Projection 交付

## 变更

- 新增 `cardsStructuralProjection.ts`，集中 structural graph base projection 与 final decoration。
- GraphView 删除 inline base nodes、visible ids、edge projection、focus graph、selection adjacency 和 node/edge decoration 逻辑。
- PathFinder source 改为依赖 base projection，避免 path highlight 改变时重置 Modal。
- 新增 `ua-cards-structural-projection.test.ts` 覆盖 function toggle hidden、selection/search/path/tour/diff 装饰与 focus 不可见状态。

## 架构收益

- **Locality**：结构图投影顺序集中在一个纯函数 Module。
- **Leverage**：GraphView 只消费 projection 输出；后续改 filter/detail/focus/diff 装饰规则不需要改主 view。
- **测试面**：projection 行为可直接用 fixture 验证，不依赖 ReactFlow 渲染。

## 回滚

回退本任务目录、新增 projection Module、新增测试，并把 GraphView inline projection 还原即可。
