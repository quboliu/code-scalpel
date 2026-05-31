# 01 需求分析

- Task ID: 202605310837-doc-live-table-and-add-to-chat
- 日期: 2026-05-31
- 级别: A（doc workbench 两项功能增强）
- 背景: doc workbench（Obsidian×Cursor）已上线 main。用户反馈两点。

## 需求

### F1 · Live Preview 表格渲染（bug 修复 + 增强）

现状：Live Preview 装饰层 S-1 只做 inline（标题/粗斜/行内码），**表格显示为裸 markdown**（`| a | b |` + `:---` 对齐行）；Reading 模式用 MarkdownView 正常渲染。
目标：Live Preview 里表格按 Obsidian 式渲染——光标不在表格内时 replace 成渲染后的 HTML 表格（block widget），光标进入时还原 markdown 供编辑。

### F2 · 选区加入对话（Cursor 式 Add to Chat）

在 Live Preview / Source 模式选中文本后，通过**快捷键 Cmd/Ctrl+L** 或**选区浮动按钮**，把选中内容作为**引用上下文**附到 AI 副栏 composer（可删引用 chip），随指令一起发给 agent（"改写这段"精准作用于选区）。

## 用户故事

1. 作为写作者，我希望 Live Preview 里表格直接渲染成表格而非裸 markdown，以便所见即所得。
2. 作为写作者，我希望选中一段文字按 Cmd/Ctrl+L 就能把它作为引用丢进 AI 对话，以便让 AI 针对这段改写/解释（像 Cursor）。

## 验收

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 表格渲染 | Live Preview 表格显示为 HTML 表格；光标点入表格还原 markdown 可编辑 |
| AC-2 | 表格 IME/编辑 | 光标在表格内编辑不崩、不串行；移出后重新渲染 |
| AC-3 | Cmd/Ctrl+L | live/source 选中文本 → 快捷键把引用加到 composer，可删，发送并入 goal |
| AC-4 | 选区浮动按钮 | 选中文本出现"加入对话 ⌘L"浮动按钮，点击同效 |
| AC-5 | 不回归 | 既有 live-preview/对话/diff/trace 不受影响；tsc + 真后端验证 |
