# 02 现状分析

## 当前实现

- `CardsPathFinderModal.tsx`
  - 管理 from/to/path/status/searching 状态。
  - 构建 selectable nodes。
  - 调用 `findShortestVisiblePath`。
  - 使用 `nodeOptionLabel` 渲染 select option。
- `useCardsPathFinder.ts`
  - 管理弹窗开关和结果高亮集合。
- `cardsVisibleGraph.ts`
  - 同时承担过滤、搜索、边聚合、选中邻接、路径查找等职责。
  - PathFinder 专属函数目前在这里：
    - `findShortestVisiblePath`
    - `nodeOptionLabel`

## UA 对照

UA `PathFinderModal.tsx` 直接在组件里做双向 BFS，并在找到路径后列出节点。Cards 已经比 UA 多一步：路径结果会回传给画布，用于高亮 nodes/edges。因此 Cards 更需要专用 Module 来保持算法、edge id 和 UI 状态之间的一致。

## 已知问题

- `cardsVisibleGraph` 过宽，PathFinder 修改会影响搜索/过滤/可见图逻辑的可读性。
- `findShortestVisiblePath` 没有专门测试，edgeIds 是否按路径顺序输出缺少保护。
- `nodeOptionLabel` 没有专门测试，未来改本地化或 detail 时容易破坏选择器可读性。

## 调用链

1. Header 或 command registry 打开 PathFinder。
2. `CardsPathFinderModal` 读取当前可见 `nodes` 和 `edges`。
3. 用户选择 from/to。
4. `findShortestVisiblePath` 返回 nodeIds/edgeIds。
5. `useCardsPathFinder` 将结果转换成 node/edge Set，画布高亮。

## 上下游影响

- 上游：当前可见图切片。
- 下游：路径高亮、节点 reveal。
- 测试：新增纯算法测试，不依赖完整 React UI。
