# Cards PathFinder Coordination 重构需求

- **级别**：A（Cards 前端内部重构，不改后端接口）
- **范围**：仅正式前端 Cards 模块。
- **背景**：Structural projection 已抽出 base projection，但 `CardsGraphView` 仍直接编排 PathFinder source、selected path node、reset 时机和跨视图 reveal request。

## 目标

1. 将 PathFinder session 与 GraphView coordination 收进一个更深的 hook；
2. `CardsGraphView` 只消费 PathFinder controller 输出，不再持有 pending reveal state；
3. 保持结构图、知识图、领域图 PathFinder 行为对等；
4. 保留 PathFinder source identity 稳定性，避免 path highlight 变化重置 Modal 结果。

## 验收

- `useCardsWorkspaceState` 不再暴露 PathFinder pending reveal state；
- `CardsGraphView` 不再直接 import PathFinder source builder / selected resolver；
- PathFinder source-aware 测试覆盖 controller reveal 与 reset 行为；
- 跑过 typecheck、PathFinder 聚焦测试、Cards 子集、全量测试、lint、build。
