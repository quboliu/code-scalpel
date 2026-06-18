# 需求分析

## 背景

UA 在 layer detail 中有一个重要交互：用户放大到一定比例后，container 会自动展开，让内部节点显现。本地 Cards 在 package detail 中也有文件展开/折叠符号的概念，但目前主要通过点击文件卡触发，尚未对齐 UA 的 zoom auto-expand 语义。

## 目标

- 在 Cards package detail 中，当用户主动放大到阈值以上时，自动展开当前 package 内尚未展开的文件。
- 只对用户触发的 viewport move 生效，避免程序化 fitView 进入 package 时立即展开所有文件。
- 只自动展开，不自动折叠，保持用户可控。
- 保持现有点击文件展开/折叠、搜索 reveal、tour reveal 逻辑不变。

## 非目标

- 不改布局算法。
- 不改变 symbol render limit。
- 不做 zoom out 自动折叠。
- 不在 overview / layer package 视图展开文件。

## 用户故事

- 作为代码阅读者，我进入 package 后，可以通过放大自然看到文件内部符号，而不需要逐个点击文件。
- 作为代码阅读者，我希望进入 package 的初始 fitView 不会把全部文件突然展开。
- 作为代码阅读者，我手动折叠文件后，不会因为普通 pan 就立刻又展开。

## 输入输出

- 输入：当前 active package、expanded file ids、React Flow viewport move 事件和 zoom 值。
- 输出：当用户 zoom-in 超过阈值时，当前 package 文件被批量加入 expanded set，符号节点显现。

## 影响范围

- `useCardsNavigation.ts`
- `CardsGraphView.tsx`
- `CardsGraphCanvas.tsx`
- 可能新增 zoom expand 判定工具和测试

## 风险

- 如果把程序化 fitView 也算作用户缩放，会导致进入 package 即自动展开，破坏节奏。
- 如果普通 pan 也触发展开，用户折叠文件后会被打断。
- 大 package 一次展开过多文件会增加画布节点，需要只在 active package 且用户 zoom-in 时触发。

## 验收

- 非 package detail 下不会触发自动展开。
- package detail 下用户 zoom-in 超过阈值会展开未展开文件。
- zoom-out 或 pan 不触发自动展开。
- 原有点击展开/折叠仍可用。
- 测试、类型检查、构建通过。
- 3000 部署并真实页面可访问。
