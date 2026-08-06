# Cards Layer Container Expansion 交付

## 变更

- 新增 `useCardsLayerContainerExpansion`，集中 layer container 手动展开/折叠、reveal 自动展开、zoom 自动展开/收回和 pending focus。
- `CardsGraphView` 删除 container expansion refs、timeout 和 reveal-expand 细节，只消费 hook Interface。
- `useCardsWorkspaceState` 删除 container expansion state，避免继续扩成杂项 workspace store。
- 新增 hook 单测覆盖 6 条状态转换。

## 架构收益

- **Locality**：container expansion 的 bug 和规则变化集中在一个 hook。
- **Leverage**：GraphView 只需要当前 active layer 展开集合和三个动作，不再知道 auto/manual 集合的内部规则。
- **测试面**：自动展开/手动折叠优先级可以通过 hook 直接测试，不需要渲染整张 graph。

## 回滚

回退本任务目录、新增 hook、新增测试，并把 GraphView/container state 恢复到上一轮 workspace state 即可。
