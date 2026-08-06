# 方案设计：UA Cards Path / Focus source-aware parity

## 候选方案

### 方案 A：只在 GraphView 切换 source 时清空 result

- 优点：改动最小。
- 缺点：result 本身仍无 source，modal reveal 仍无法携带 source，测试无法覆盖三类 source result 合同。

### 方案 B：让 `PathFinderResult` 携带 source，并让 hook/source/modal 都校验 source

- 优点：结果自描述，hook 可 fail-closed 清理 source mismatch，modal reveal 可把 source 带回父层。
- 缺点：需要更新类型、测试和 GraphView 接线。

选择方案 B。

## 最终方案

- 在 `PathFinderResult` 中加入 `source` 与 `mode`，两者均绑定当前 `CardsGraphViewMode`。`mode` 保持与现有 `CardsPathSource.mode` 语义一致，方便调用方按 active source 校验。
- `findShortestVisiblePath` 增加 source 参数，返回带 source/mode 的 result。
- `CardsPathNodeOption` 增加可选 `sourceNodeId`，并新增 selected node 解析函数：
  - direct id 命中当前 source 节点时使用 direct id；
  - direct 不命中但唯一 `sourceNodeId` 命中时，返回当前 source 的 node id；
  - 多个或没有匹配时返回 `null`，fail-closed 不猜测。
- `useCardsPathFinder(activeSource)` 只暴露与当前 source 匹配的 result/highlight ids；source mismatch 时派生为空，并通过 effect 清理内部旧 result。
- `CardsPathFinderModal`：
  - 搜索时把 `source.mode` 写入 result；
  - source / selected 变化时清空旧 result；
  - reveal callback 改为 `{ source, nodeId }`。
- `CardsGraphView`：
  - 传入 `useCardsPathFinder(graphViewMode)`；
  - 用 `resolveSelectedPathNodeId` 计算 modal 的 selected start node；
  - path reveal 使用 pending state：先切 `graphViewMode`，等 active view 提交后再调用对应 source 的 reveal/focus。

## 实施切片

1. 更新 PathFinder 类型与纯函数，补 source-aware result 和 selected resolver。
2. 更新 hook，做 active source gating 和 source mismatch 清理。
3. 更新 modal 与 GraphView 接线，保证 reveal 带 source 并通过 active view 执行。
4. 更新 focused tests，覆盖三类 source result、selected resolver、source mismatch 清理、reveal callback。
5. 跑相关 Vitest；如类型风险未被 Vitest 覆盖，再跑 build。

## 兼容性

- `PathFinderResult` 是本 Cards 目录内使用的 UI 状态类型；调用点集中，更新成本可控。
- 不改移动端专用组件；移动端打开 PathFinder 的行为暂不扩展。

## 回滚方案

- 回滚本任务 commit 即可恢复旧 PathFinder 行为。

## 验证方案

- 在 `web/app` 跑 `npx vitest run src/__tests__/codesets/ua-cards-pathfinder-feature.test.ts`。
- 必要时跑 `npm run build` 或更宽的 Vitest，确认 TypeScript/React 接线无破坏。
