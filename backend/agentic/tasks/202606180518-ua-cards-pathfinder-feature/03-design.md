# 03 方案设计

## 候选方案

### 方案 A：保留现状，只补测试

- 优点：改动少。
- 缺点：`cardsVisibleGraph` 继续变宽，后续路径解释仍缺少明确 Module。

### 方案 B：新增 `cardsPathFinder.ts`

- 移动 `findShortestVisiblePath`、`nodeOptionLabel` 和相关 helper。
- 新增 `selectablePathNodes(nodes)`，集中处理隐藏节点过滤与排序。
- `CardsPathFinderModal` 只负责 UI 状态和渲染。

### 方案 C：重写 PathFinder 为完整 feature store

- 优点：最彻底。
- 缺点：当前 `useCardsPathFinder` 已够用，一次性 store 化会扩大切片。

## 最终方案

采用方案 B。它把 PathFinder 知识集中到一个深 Module，接口小而稳定，后续可继续增加路径说明、edge category 权重、RelationshipPath adapter。

## 变更点

- 新增 `cardsPathFinder.ts`
  - `selectablePathNodes`
  - `findShortestVisiblePath`
  - `nodeOptionLabel`
- `CardsPathFinderModal` 改 import。
- `cardsVisibleGraph` 删除 PathFinder 专属函数和不再需要的 `Node` import。
- 新增 `ua-cards-pathfinder-feature.test.ts`。
- 更新 UA parity matrix。

## 兼容性

- `PathFinderResult` 结构不变。
- 弹窗 test id 不变。
- BFS 双向遍历行为不变。

## 回滚方案

如出现问题，可把函数恢复到 `cardsVisibleGraph` 并改回 import。由于没有数据结构变更，回滚风险低。

## 验证方案

- `git diff --check`
- `cd web/app && npm run test -- ua-cards-pathfinder-feature ua-cards-export-menu ua-cards-command-registry`
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`
- 部署 frontend 到 3000
- `frontend-verify`：
  - 打开 PathFinder。
  - from/to select 存在。
  - 可选节点数大于 1。
  - console error 为 0。
