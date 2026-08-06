# Cards Reveal Coordination 重构需求

- **级别**：A（Cards 前端内部重构，不改后端接口）
- **范围**：仅正式前端 Cards 模块。
- **背景**：PathFinder coordination 已收进 controller，但 `CardsGraphView` 仍散落 search、tour、sidebar、knowledge/domain、structural reveal 的调用顺序。

## 目标

1. 将 Cards reveal coordination 收进一个 hook；
2. `CardsGraphView` 不再直接持有 `revealSelectionWithDetail`、`revealNodeWithDetail`、`revealTourReference`、search reveal 分支；
3. 保持现有 reveal 行为对等：
   - symbol reveal 仍提升到 symbol detail level；
   - structural reveal 仍展开 layer container；
   - knowledge/domain reveal 仍 focus project node；
   - tour reveal 仍只在当前 view 生效；
   - search reveal 后仍关闭 search；
   - domain search 目标不在 native domain graph 时仍回落到 structural reveal。

## 验收

- 新增 `useCardsRevealCoordinator`；
- `CardsGraphView` 只消费 reveal coordinator 输出；
- 新增 reveal coordinator 聚焦测试；
- 跑过 typecheck、reveal 聚焦测试、Cards 子集、全量测试、lint、build。
