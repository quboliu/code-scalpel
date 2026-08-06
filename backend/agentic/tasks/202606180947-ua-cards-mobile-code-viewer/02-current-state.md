# 现状分析

## UA 原生实现

参考文件：`agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/MobileLayout.tsx`。

UA 在 mobile layout 中：

- `codeViewerOpen` 时渲染固定定位遮罩。
- 内层 viewer 以 `presentation="modal"` 渲染。
- 点击遮罩关闭 viewer。
- 这段逻辑只属于 mobile layout。

## 本地 Cards 现状

参考文件：

- `CardsGraphView.tsx`
- `CardsCodeViewer.tsx`
- `cards.module.css`

当前实现：

- `codeViewerSelection && !codeViewerExpanded` 时渲染 `codeViewerDock`。
- `codeViewerSelection && codeViewerExpanded` 时渲染 `codeViewerBackdrop` + `codeViewerModal`。
- 移动端 shell 复用了这两个节点，所以小屏也会先出现 dock。

问题：

- 移动端 dock 会和底部导航竞争空间。
- 小屏用户多一步 expand，不符合 UA 原生移动端。
