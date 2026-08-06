# 现状分析

## 当前实现位置

- `CardsSearchBar`：搜索结果点击后调用 `revealSelection(result.selection, result.nodeId)`。
- `useCardsNavigation`：`revealSelection` 会把 file/symbol 定位到结构视图的 package detail，package 定位到 layer package overview。
- `CardsDomainGraphCanvas`：内部维护本地 `activeDomainId`，通过双击领域卡片进入领域详情。
- `cardsDomainGraph`：领域详情只展示每个 layer 中 top 12 packages，以及每个 package 中 top 4 files。

## 关键路径

1. 用户在 Cards 顶部搜索。
2. 点击搜索结果。
3. `revealSelection` 更新 `selectedNodeId` 和结构导航上下文。
4. 右侧 `InfoPanel` 读取 `selectedSelection` 后更新。
5. 领域画布只看到 `selectedNodeId`，不会根据被选中的 package/file/symbol 自动进入对应领域。

## 已知问题

- 搜索结果和领域画布存在状态断层。
- 如果目标 package/file 不在领域详情 top-N 内，即使进入领域详情也看不到目标节点。
- 符号没有领域节点，当前没有明确的领域代理高亮策略。
- 领域“返回总览”如果简单由 `selectedNodeId` 反推 active domain，可能会被自动进入逻辑立刻覆盖。

## UA 对照

UA 原生通过 store 统一管理 `selectedNodeId`、`activeDomainId` 和 sidebar。`DomainGraphView` 进入详情依赖 `activeDomainId`，节点信息与搜索结果也读同一份 store。因此用户操作不会出现“信息栏选中了，领域图不跟随”的断层。

本项目暂不直接引入 Zustand store，但应让领域模式消费同一份 `selectedNodeId`，并把“搜索命中所属领域”映射为领域画布状态。
