# 现状分析

## UA 实现

UA `CodeViewer.tsx`：

- 使用 `prism-react-renderer` 的 `Highlight` 与 `themes.vsDark`。
- 通过 `/file-content.json?token=...&path=...` 获取源码。
- 根据节点 `filePath` 和 `lineRange` 显示文件路径、语言、行范围。
- 支持 sidebar 和 modal。
- 加载态、错误态、无文件态完整。

## 本地实现

本地 `CardsCodeViewer.tsx`：

- 通过 `api.files.content(projectId, sourcePath)` 获取源码。
- 支持 file/symbol 两种 selection。
- 支持复制可见源码。
- 支持 focused 模式，使用 `buildCodeViewerSegments` 折叠非焦点行。
- 支持 highlighted line 自动滚动。
- 支持二进制、truncated、retry。
- 当前 `<code>{segment.text}</code>` 只是纯文本，没有语法 token 样式。

## 差距

- 本地缺少 UA 原生语法高亮。
- 本地 CSS 中 `.codeLine code` 是单个纯文本 code 节点，不适合 token 级样式。

## 约束

- 不能为了高亮丢掉现有折叠/复制/聚焦能力。
- 新依赖使用 UA 同版本 `prism-react-renderer@^2.4.1`。
