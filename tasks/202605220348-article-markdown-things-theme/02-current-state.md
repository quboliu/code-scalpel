# 02 现状分析：Article Markdown 预览迁移 Things 主题

## 文档信息

- Task ID: 202605220348-article-markdown-things-theme
- 需求标题: Article Markdown 预览增强与 Things 主题默认化
- 日期: 2026-05-22
- 负责人: Codex

## 1. 当前功能实现位置

- Article 详情页: `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`
- Markdown 渲染组件: `web/app/src/components/doc-collection/MarkdownView.tsx`
- 其他 Markdown 直渲染组件: Advisor、Agent、QA、Graph Explain 等页面内直接使用 `ReactMarkdown`
- 右侧模块的 Markdown 片段渲染: `web/app/src/components/doc-collection/DocSideModules.tsx`
- 全局样式入口: `web/app/src/app/globals.css`

## 2. 关键代码路径

1. 详情页通过 `api.documents.get(documentId)` 读取文档。
2. 阅读模式下取 `liveMarkdown ?? doc.markdown ?? ''`。
3. 详情页把 Markdown 文本传给 `MarkdownView`。
4. `MarkdownView` 使用 `ReactMarkdown` + `remarkGfm` 渲染。
5. `MarkdownView` 在 `pre` 层拦截图表 fenced code block，并转给 `GraphRenderer` 或 `MarkmapDiagram`。

## 3. 数据流 / 调用链

```text
/doc-collections/:documentId
  -> api.documents.get(documentId)
  -> readMarkdown
  -> <MarkdownView markdown={readMarkdown} className={PROSE_CLASS} />
  -> ReactMarkdown + remarkGfm
  -> 普通 Markdown DOM / 图表组件
```

## 4. 已知问题

- 当前多个 Markdown 场景依赖 Tailwind typography 的 `prose` 类或手写 Tailwind 子选择器，视觉不是 Things/Obsidian 风格且风格不统一。
- `MarkdownView` 只启用 GFM，缺少 Obsidian 常见语法：
  - `==highlight==`
  - `[[Wiki Link]]` / `[[目标|别名]]`
  - 内联 `#tag`
  - `- [/]`、`- [-]`、`- [>]` 等 Things 扩展任务状态
- 上游 `theme.css` 以 Obsidian 为运行环境，依赖 `.theme-light`、`.theme-dark`、`.markdown-preview-view`、`.markdown-rendered`、`body.*` 等选择器和变量。
- 如果原样全局导入上游 CSS，会影响全站 `body`、`img`、`strong`、`em` 等元素。

## 5. 相关模块、接口、配置、表结构

| 类别 | 位置 | 说明 |
| --- | --- | --- |
| 前端页面 | `doc-collections/[documentId]/page.tsx` | 阅读/编辑切换与 Markdown 容器 |
| 前端组件 | `MarkdownView.tsx` | Markdown 渲染和图表 fenced block 拦截 |
| 前端组件 | Advisor、Agent、QA、Graph Explain | 多处直接 `ReactMarkdown`，需统一 |
| 前端样式 | `globals.css` | 需要导入主题 CSS |
| 后端接口 | `api.documents.get/update` | 本任务只消费，不改接口 |
| 数据库 | documents 表 | 不改结构 |

## 6. 上游主题现状

- 仓库: `https://github.com/colineckert/obsidian-things`
- Manifest: `name = Things`，`version = 2.2.3`
- 许可证: MIT
- 核心文件:
  - `theme.css`: 1933 行，包含主题变量、亮暗色、Markdown、任务列表、代码块、插件样式等。
  - `LICENSE`: MIT 许可证文本。
  - `README.md`: 描述 Things-inspired palette、light/dark theme、checkbox styling 等功能。

## 7. 可能受影响的上下游

- 受影响:
  - Article 文档详情页阅读模式。
  - `MarkdownView` 的所有调用方。
  - 直接使用 `ReactMarkdown` 的 Markdown 消息、报告、解释面板。
- 不应受影响:
  - 编辑模式 Monaco Markdown 编辑器。
  - 首页、dashboard 导航、代码集、图谱、绘图模块。
  - 后端 API 与数据库。

## 8. 结论

现有实现适合做统一增强：保留 `ReactMarkdown` 渲染链路和图表 code block 支持，在其上增加 Obsidian/Things 语法插件，并把上游 CSS 转换为 Markdown 容器专用作用域。不得全站直接导入原主题。
