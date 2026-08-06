# 02 现状分析

## 当前实现

`CardsCodeViewer.tsx` 使用 `useQuery` 调用 `api.files.content(projectId, sourcePath)` 获取源码。组件根据 `selection.kind` 判断文件或符号，符号选择时用 `startLine` / `endLine` 生成 `highlightedRange`，加载成功后按行渲染 `<pre>`，并把第一条高亮行滚到中间。

渲染层面已有：

- dock 和 modal 两种 presentation。
- 语言、行范围、标题、路径。
- 加载态、错误态、二进制态、空态。
- 文件行数、大小、截断标识。
- 行号和符号行高亮。

## UA 对照

UA 原生 `CodeViewer` 位于 `/home/quboliu/WorkSpace/Test/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/CodeViewer.tsx`。它的主要能力是：

- 从当前选中节点解析 `filePath` 和 `lineRange`。
- 支持 sidebar / modal presentation。
- 展示语言标签、行范围、节点名、文件路径。
- 支持源码加载、错误态、行号、符号行高亮。
- 使用 `prism-react-renderer` 做语法高亮。

UA 原生没有复制按钮，也没有符号上下文折叠按钮；这两个属于我们在 Code Scalpel 场景里的增强能力。

## 当前缺口

- 没有复制源码/片段能力，读代码后的下一步操作不顺。
- 没有“只看符号附近上下文”的折叠能力，长文件会吞掉重点。
- 错误态只展示错误，没有重试入口。
- 缺少 CodeViewer 工具行为的单测覆盖和稳定 test id。

## 上下游

- 上游：`CardsGraphView` 通过 `useCardsCodeViewer` 控制 selection 和 expanded 状态。
- 下游：真实浏览器验证依赖 3000 页面上的 DOM 和控制按钮。
- 兼容性：不能改变 `onClose` / `onExpand` 语义，否则会影响 Esc 关闭和 dock/modal 切换。
