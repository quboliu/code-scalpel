# 方案设计

## 候选方案

### 方案 A：在 Canvas 内直接展开

优点：离 viewport 事件最近。

缺点：Canvas 不应该知道 package、file 和 expanded state，职责会混乱。

### 方案 B：Canvas 只上报 viewport move，GraphView 决策

优点：

- Canvas 保持纯画布适配层。
- GraphView 拥有 active package 和 expanded ids，可做业务决策。
- 接近 UA 的 GraphView onMove 结构。

缺点：需要扩展 Canvas props。

## 最终方案

采用方案 B。

## 实施切片

1. 新增纯函数 `shouldAutoExpandFilesOnZoom`，封装 zoom expand 判定。
2. `useCardsNavigation` 暴露 `expandFilesForPackage(packageId, fileIds)`。
3. `CardsGraphCanvas` 增加 `onViewportMoveStart` 与 `onViewportMove` prop，并分别传给 React Flow `onMoveStart` / `onMove`。
4. `CardsGraphView` 用 `onMoveStart` 记录本次用户手势的起点 zoom，用 `onMove` 加 debounce 做展开决策：
   - `event === null` 直接跳过。
   - 非 package detail 跳过。
   - zoom 未超过阈值跳过。
   - zoom 未增加跳过。
   - 只有存在未展开文件才批量展开。
5. 增加纯函数测试，覆盖 overview、zoom-out、pan、zoom-in、已全展开。

## 数据结构变更

无 API / 后端数据结构变更。

## 兼容性

- 点击 file 展开/折叠仍走原有 `setFileExpanded`。
- reveal file/symbol 仍展开对应文件。
- 搜索、tour、path finder 不变。

## 验证方案

- `npm run test -- src/__tests__/codesets/ua-cards-zoom-expand.test.ts`
- `npx tsc --noEmit`
- `npm run build`
- 部署 3000。
- 真实浏览器进入 package 后用 wheel zoom，确认符号卡数量增加且无 console error。
