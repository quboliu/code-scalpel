# 02 现状分析

## UA 原生实现

- `FileExplorer.tsx`：
  - 从 graph nodes 的 `filePath` 归一化并构建 `FileEntry` 树。
  - `folder` row 单击展开/收起。
  - `file` row 双击执行 `navigateToNode(nodeId)` 和 `openCodeViewer(nodeId)`。
  - 文件树按 folder 优先、名称排序。

## Cards 当前实现

- `CardsFilesPanel.tsx`：
  - 直接遍历 `model.files`。
  - 显示 `swatch + file path + symbolCount`。
  - 点击调用 `onPick(file.nodeId)`。
- `CardsSidebar.tsx`：
  - Files tab 的 `onPick` 只调用 `onReveal(nodeId)` 并切回 Info tab。
  - 未把 `onOpenCode` 传给 Files panel。

## 差距

- 缺树形目录。
- 缺 folder 展开/收起。
- 缺双击文件打开 Code Viewer。
- Files tab 与 UA 源码行为不一致。

## 可复用基础

- `useCardsNavigation.revealNode` 已能进入文件所在 layer/package 并展开文件。
- `useCardsCodeViewer.openCodeViewer` 可通过 `CardsSelection` 打开文件源码。
- `model.nodeToSelection` 可由 `file.nodeId` 找到 `CardsSelection`。
