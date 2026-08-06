# 现状分析

## UA 实现

UA `GraphView.tsx` 在 layer detail 中监听 React Flow `onMove`：

- `event === null` 时认为是程序化 move，跳过。
- 只在 zoom > 1.0 且 zoom 增加时触发。
- 使用 debounce，避免每个 move 事件都立即展开。
- 只展开，不自动折叠。

## 本地实现

关键位置：

- `useCardsNavigation.ts`
  - `expandedFileIdsByPackage` 保存每个 package 的展开文件集合。
  - `setFileExpanded` 是 hook 内部函数。
  - 点击 file 会切换展开状态。
  - reveal file/symbol 会展开对应文件。
- `CardsGraphView.tsx`
  - 根据 `expandedFileIds` 决定 symbol 是否可见与 symbol 位置。
- `CardsGraphCanvas.tsx`
  - React Flow 已启用缩放、pan 和触控板交互。
  - 当前没有把 `onMove` 暴露给上层业务。
- `cardsVisibleGraph.ts`
  - `isNodeVisibleInPackageDetail` 用 expanded file set 控制 symbol 可见性。
  - `buildVisibleEdges` 会把未展开 symbol 的关系投影到 file。

## 差距

- 没有用户 zoom-in 自动展开文件。
- `setFileExpanded` 不能被 GraphView 直接用于批量展开。
- `CardsGraphCanvas` 没有向上暴露 viewport move 事件。

## 关键约束

- 自动展开只能在 `activePackage` 存在时发生。
- 自动展开应基于用户事件，而不是程序化 fitView。
- 需要避免 pan 触发；至少要求 zoom 值比上一次用户 move 增大。
