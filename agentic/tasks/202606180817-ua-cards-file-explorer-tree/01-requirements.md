# 01 需求分析

## 背景

Cards 视图继续按 Understand Anything 原生交互完整接入推进。UA `FileExplorer` 在侧栏 Files tab 中按 `filePath` 构建树形目录，文件夹可展开，双击文件会导航到对应图节点并打开源码查看器。当前 Cards `FilesPanel` 只是扁平文件列表，点击后只 reveal 到 Info tab，不会打开 Code Viewer。

## 目标

- 将 Cards Files tab 升级为 UA 风格文件树。
- 支持文件夹展开/收起。
- 文件按目录优先、名称排序。
- 双击文件时：
  - 导航到该文件所在 layer/package detail。
  - 选中该文件节点。
  - 打开 Code Viewer。
- 单击文件仍可只导航/选中，避免误触直接打开源码。

## 非目标

- 不改文件内容 API。
- 不改 Code Viewer 本身。
- 不改 graph layout、边线、主题或搜索。

## 用户故事

- 作为 Cards 用户，我希望在 Files tab 里按目录结构浏览文件，而不是只能看一条扁平长列表。
- 作为 Cards 用户，我希望双击某个文件就像 UA 一样进入对应节点并打开源码。

## 影响范围

- `components/panels/CardsFilesPanel.tsx`
- `components/CardsSidebar.tsx`
- `lib/locales.ts`
- `cards.module.css`

## 验收标准

- Files tab 显示树形目录，至少存在 folder row 和 file row。
- 点击 folder 可展开/收起。
- 单击 file 会 reveal 文件节点并切回 Info tab。
- 双击 file 会 reveal 文件节点并打开 Code Viewer dock。
- 前端构建通过。
- 部署到 3000 后，真实浏览器验证 Files tab、文件夹展开、双击文件打开 Code Viewer，Console errors 为 `0`。
