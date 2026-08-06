# 现状分析

## UA 实现

参考文件：

- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/DomainGraphView.tsx`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/utils/layout.ts`
- `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/utils/elk-layout.ts`

UA 的流程：

1. `buildDomainOverview` 或 `buildDomainDetail` 先构造未定位节点、边和尺寸表。
2. `nodesToElkInput` 把 React Flow nodes/edges 转成 ELK 输入。
3. `applyElkLayout` 异步计算位置。
4. `mergeElkPositions` 把 ELK 坐标合并回 React Flow nodes。
5. `ReactFlow` 在布局后的 nodes 上渲染。

## 本地实现

参考文件：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDomainGraphCanvas.tsx`

当前状态：

- `buildCardsDomainOverview` 直接用 `overviewPosition(index, total)` 生成网格坐标。
- `buildCardsDomainDetail` 直接用 `x/y` 行列坐标。
- `CardsDomainGraphCanvas` 同步拿到 slice 后直接渲染。

## 可复用资源

- `web/app/package.json` 已有 `elkjs`。
- `web/app/node_modules/elkjs/lib/elk.bundled.d.ts` 存在，TypeScript 可以直接导入 `elkjs/lib/elk.bundled.js`。

## 问题

- 坐标不由图关系决定，领域视图越大越像机械排版。
- 与 UA `DomainGraphView` 的源码级行为差距明显。
- 详情视图 flow/step 行列布局在大 package 下会横向过长。
