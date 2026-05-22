# 05 交付总结与闭环：Article Markdown 预览迁移 Things 主题

## 文档信息

- Task ID: 202605220348-article-markdown-things-theme
- 需求标题: Article Markdown 预览增强与 Things 主题默认化
- 日期: 2026-05-22
- 负责人: Codex

## 1. 变更说明

本次将 Obsidian Things 主题迁移为前端 Markdown 默认主题，并把 Article、Advisor、Agent、QA、Graph Explain 等 Markdown 渲染场景统一到 `MarkdownView`。

主要改动：

- 新增 `web/app/src/styles/obsidian-things-scoped.css`，保存上游 Things 2.2.3 主题声明，并将选择器作用域限制在 `.things-markdown`。
- 新增 `web/app/src/styles/obsidian-things-LICENSE.txt`，保留上游 MIT 许可证。
- 增强 `MarkdownView`：
  - 默认 `theme="things"`。
  - 支持 `compact` 紧凑模式。
  - 支持 Obsidian 高亮、wiki link、tag、扩展任务状态。
  - 保留 Mermaid、Graphviz、D2、PlantUML、Markmap fenced code block 能力。
- 替换直接 `ReactMarkdown` 调用点，所有 Markdown 场景默认走 Things 主题。
- Article 详情页移除原 `prose` 阅读样式，改用 Things 默认阅读容器。

## 2. 为什么这么改

上游 Things 是 Obsidian 应用主题，原 CSS 含 `body`、`img`、`.theme-light`、`.markdown-preview-view` 等全局选择器。直接导入会污染全站，因此采用“上游 CSS 作用域化 + ReactMarkdown DOM 兼容层”的方案，在尽量保留主题原貌的同时，把影响范围限制在 Markdown 渲染容器内。

## 3. 改动文件

- `web/app/src/styles/obsidian-things-scoped.css`
- `web/app/src/styles/obsidian-things-LICENSE.txt`
- `web/app/src/components/doc-collection/MarkdownView.tsx`
- `web/app/src/components/doc-collection/DocSideModules.tsx`
- `web/app/src/components/agent/streaming-text.tsx`
- `web/app/src/components/advisor/chat-message.tsx`
- `web/app/src/components/advisor/streaming-message.tsx`
- `web/app/src/app/layout.tsx`
- `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/agent/run/[slug]/page.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/components/GraphExplainPanel.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_legacy/components/GraphExplainPanel.tsx`
- `web/app/src/app/(dashboard)/tasks/active/page.tsx`

## 4. 配置 / 接口 / 数据变更

- 接口变更: 无。
- 数据结构变更: 无。
- 部署配置变更: 无。
- 前端样式入口: `layout.tsx` 新增主题 CSS import。

## 5. 验证结果

- ✅ `npm run build` 通过。
- ✅ 直接 `ReactMarkdown` 调用点已收敛到 `MarkdownView`。
- ✅ Puppeteer 在 3002 验证目标 Article 页面：
  - `.things-markdown` 存在。
  - `==高亮==` 渲染为 `mark`。
  - `[[内部链接|别名]]` 渲染为 `.internal-link`。
  - `#默认主题` 渲染为 `.tag`。
  - `- [/]` 渲染出 `data-task="/"`。
  - GFM 表格和代码块存在。

## 6. 已知限制

- 上游 Things 的 Obsidian 插件专用样式已保留在作用域 CSS 内，但只有当前 ReactMarkdown 能产生的 DOM 会实际生效。
- 未开启 raw HTML 渲染，因此不支持用户 Markdown 中的任意 HTML。这是安全边界选择。
- 上游 Things 的插件专用样式只有对应 DOM 存在时才会生效；当前已覆盖系统内 `ReactMarkdown` 生成的 Markdown 场景。

## 7. 闭环结论

本任务已闭环：

- ✅ Commit: `12a7991 feat(markdown): adopt things theme by default`
- ✅ Push: `main -> origin/main`
- ✅ 3000 frontend 已更新。
- ✅ Article 目标页与 Advisor 非 Article Markdown 场景均完成浏览器症状级验证。
- ✅ 复查时发现普通构建后容器仍是旧产物，已通过 `build --no-cache frontend` 修正并重新验证。
- ⚠️ 用户原始文档 ID `822d744c-6cc8-4d11-860d-157c7d1ab22f` 当前后端返回 404；真实存在的文档 `69ef600b-ecea-4d3c-a6d8-56a5375ec472` 已验证通过。

上线结论：可发布。
