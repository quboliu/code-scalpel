# 方案设计

## 候选方案

### 方案 A：继续复用 selected node

优点：改动最小。

缺点：无法表达 UA 的 `tourHighlightedNodeIds`，也无法区分“用户选中”和“导览高亮”，后续扩展到多节点 tour 会受限。

### 方案 B：引入 Cards tour highlighted ids

优点：

- 与 UA 的 `tourHighlightedNodeIds` 概念一致。
- 可以独立控制高亮、fit 和 pending overlay。
- 未来可扩展为 package/file/symbol 多节点导览。

缺点：需要改 hook、graph view、canvas、node data 和样式。

## 最终方案

采用方案 B。

## 实施切片

1. 在 `useCardsTour` 中计算并返回 `tourHighlightedNodeIds`。
2. 在 `CardsNodeData` 增加 `isTourHit`。
3. 在 `CardsGraphView` 节点装饰阶段给 tour highlighted 节点打 `isTourHit`。
4. 在 `CardsNodes` 增加 tour hit class。
5. 在 `CardsGraphCanvas` 增加 `TourHighlightedFitView`：
   - tour ids 为空时清 pending。
   - 使用 `requestAnimationFrame` 等待 `getNode(id)` 可用。
   - ready 后 `fitView({ nodes, duration, padding })`。
   - 超时后 fallback 到普通 `fitView` 并清 pending。
6. tour active 时禁用 selected-node fit，避免 selected fit 覆盖 tour fit。
7. 增加定位 pending overlay 和 CSS。
8. 增加测试覆盖 tour ids 计算和节点数据装饰。

## 数据结构变更

仅前端类型扩展：

- `CardsNodeData.isTourHit?: boolean`

不改 API 和持久化数据。

## 兼容性

- Learn panel API 保持不变。
- 快捷键继续调用 `goLearnTourStep`。
- 非 tour 模式下节点样式和 fit 行为不变。

## 验证方案

- 新增/更新 tour 相关单元测试。
- `npm run test -- <target tests>`
- `npx tsc --noEmit`
- `npm run build`
- 重建部署 3000。
- 真实浏览器启动 Learn tour，确认 tour 高亮和定位提示没有 console error。
