# Cards Reveal Coordination 交付

## 改动

1. 新增 `useCardsRevealCoordinator()`，集中 structural / knowledge / domain / search / tour reveal ordering；
2. `CardsGraphView.tsx` 删除内联 reveal helper 与 search reveal 分支，只消费 coordinator 输出；
3. PathFinder controller 改为接收 coordinator 的 `revealProjectNode`；
4. 新增 `ua-cards-reveal-coordinator.test.tsx`，覆盖 symbol detail 提升、domain search fallback、native knowledge/domain search focus、tour source gating。

## 结果

- `CardsGraphView.tsx` 从 1014 行降到 985 行；
- reveal ordering 的 locality 提升：detail-level 提升、container 展开、domain fallback、search close 集中在一个 hook；
- 现有 navigation state、SearchBar、Sidebar、PathFinder Modal props contract 保持不变。

## 风险

- 主要风险是 search reveal 与 tour reveal 的分支顺序变化；已用 hook 测试、parity smoke、Cards 子集和全量测试覆盖；
- 本切片不触碰后端、不触碰 dev server、不改部署端口。
