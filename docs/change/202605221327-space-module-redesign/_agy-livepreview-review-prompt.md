# 评审任务：Markdown Live 模式 Things 主题对齐 + GFM 表格

你当前工作目录就在分支 worktree：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign`。**只读评审，不改任何文件**。

## 背景

worktree 上一轮 codex 修了 Markdown Live 模式两个症状：
1. GFM 表格（`|---|`）在 Live 模式下显示为纯文本，没渲染成 `<table>`
2. Live 模式视觉不是系统默认的 Things 主题，看起来跟 read 模式不一致

codex 的修法见 `docs/change/202605221327-space-module-redesign/04-verification.md`，关键改动：
- 装 `@udecode/plate-table^48.0.6`
- `_lib/markdown.ts`：`MarkdownPlugin.configure({ options: { remarkPlugins: [remarkGfm] } })` + 注册 `TablePlugin/TableRowPlugin/TableCellPlugin/TableCellHeaderPlugin`
- `_components/editors/MarkdownEditor.tsx`：Live wrapper 加 `things-markdown theme-light fancy-code fancy-highlight heading-underline-color` 等 class、删自定义 Tailwind 子选择器、新增 `renderCodeElement` 对 `code_block` 的 `mermaid/graphviz/dot/d2` 分流到 `GraphRenderer`
- 加一个 markdown 表格 case 进 golden test

容器跑在 host port 3002（已经重建过、curl `http://localhost:3002/` 返 200）。

## 你要评审什么

聚焦下面 5 项，**用 file:line 给证据**：

1. **Things 主题是否真的接上了**：Live 编辑器（`MarkdownLiveBody` in `_components/editors/MarkdownEditor.tsx`）外层 wrapper class 串是否完整与 `MarkdownView` 的一致？有没有遗漏 `markdown-reading-view` / `markdown-preview-view markdown-rendered` 这些子层（read 模式用的）？
2. **GFM 表格 / 删除线 / 任务列表是否会真的渲染**：`_lib/markdown.ts` 里 `MarkdownPlugin.configure` 是否真的把 `remarkGfm` 注入到 `remarkPlugins`？`TablePlugin` 是否在 `MARKDOWN_EDITOR_PLUGINS` 列表里？
3. **`renderCodeElement` 对图表 fence 的处理是否正确**：是否仅在 code_block + 已知 lang 时分流，否则回退到默认 PlateElement？`contentEditable={false}` 是否到位（不然用户敲 mermaid 源码会编辑那个 div）？有没有可能引发 React key/重渲染问题？
4. **改动是否绕过/抵消了 Things 主题**：有没有偷偷写 `[&_h1]:...` `[&_table]:...` 这种自定义 Tailwind 子选择器（用户硬约束禁止）？现存的 `PLATE_STYLES` 是否仅保留 contenteditable 必需样式？
5. **遗留漏洞**：和 `MarkdownView`（`web/app/src/components/doc-collection/MarkdownView.tsx` 的 `remarkObsidianThings` + 自定义 `Pre`）相比，Live 模式还差什么 —— wikilink `[[ ]]` / Obsidian 标签 `#tag` / `==高亮==` / callout `> [!NOTE]` 等？

## 输出要求

中文输出、结构化、每条带【阻塞】/【建议】/【可选】+ file:line。

**严格**：你的意见会被交叉验证 —— 我会拿 grep 一一查证。**不要凭印象推断**，每条都给具体证据。宽泛建议（"美化"、"加注释"）会被驳回。

最后一段：「总体结论：可以发布 / 修订后可发布 / 不可发布」。
