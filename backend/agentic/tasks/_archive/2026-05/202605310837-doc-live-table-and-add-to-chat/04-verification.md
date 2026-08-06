# 04 部署与验证

- Task ID: 202605310837-doc-live-table-and-add-to-chat
- 日期: 2026-05-31

## F1 · Live Preview 表格渲染

### 实现

- `markdown-live-preview.ts`：
  - `TableWidget`（block widget）：把 markdown 表格渲染成 HTML `<table>`（解析 header/对齐行/body，对齐 left/center/right，cell 内联用 `renderInlineToFragment` 渲染 **粗**/*斜*/`码`，全程 `textContent` 防 XSS）；点击 widget dispatch 光标进表格 → 还原 markdown 编辑。
  - `tableField`（**StateField**）：CM6 不允许 ViewPlugin 提供 block 装饰（实测 `RangeError: Block decorations may not be specified via plugins`），故表格走 StateField；光标在表格内不渲染（露 markdown），否则整块 replace 成 widget。
  - inline 装饰仍在 ViewPlugin（viewport 优化），表格 block 在 StateField，两者并存。

### 验证（dev + chromium）

| 验证项 | 结果 |
| --- | --- |
| 表格渲染 | ✅ 截图 table-test2：HTML 表格、对齐生效（居中/右对齐）、cell 内联（粗体/`code`）、斑马纹、分隔行消失 |
| 点击还原 | ✅ table-click 脚本：点表格后 raw `|` 0→20、widget 消失，进入 markdown 编辑 |
| tsc | exit 0 |

## F2 · 选区加入对话（Cursor 式 Add to Chat）

### 实现

- `MarkdownLiveEditor.tsx`：`Mod-l`（Cmd/Ctrl+L）keymap + `showTooltip` StateField 浮动按钮「＋ 加入对话 ⌘L」→ `onAddToChat(选中文本)`（live/source 都生效）。
- `DocCanvas` 透传 `onAddToChat`；`DocWorkbenchShell` 持 `quotedContext` 状态、`handleAddToChat` 设引用 + 开副栏；`DocAiRail` 在 composer 上方渲染可删引用 chip，发送时 `goal = quotePrefix + 引用块 + draft`，发完清空。
- i18n：新增 `rail.quotePrefix` / `rail.clearQuote`（en/zh）。

### 验证（真页面 /workbench/doc + chromium）

| 验证项 | 结果 |
| --- | --- |
| 选区浮动按钮 | ✅ Ctrl+A 选区 → `.cm-add-to-chat-btn` 出现（floatBtn=true）、`.cm-tooltip` 在 DOM |
| Cmd/Ctrl+L | ✅ Ctrl+L 后引用 chip 入副栏（chipText=选中内容）|
| 引用并入发送 | ✅ submit 时 goal 拼 quotePrefix + 引用块（代码路径）|
| tsc | exit 0 |

> 注：F2 浮动按钮定位在选区末尾（`pos: sel.to`）；大选区会把整篇 Live Preview 揭开为 markdown（选区触及全部元素，符合预期），正常段落级选区按钮就在选区旁。

## codex 复审（已完成，triage）

codex 确认 XSS 安全（`textContent`/`createTextNode`，无 innerHTML）、StateField 做 block 装饰方向正确、`selection.eq` 触发正确。

**当场修复（tsc 0 + 边界 e2e 复验）：**
1. **P1 表格后无空行文本被隐藏**：lezer 把表格后紧跟的非空行并入 Table 节点，widget 隐藏却不渲染 → 文本消失。修：只替换从表格首起**连续含 `|` 的行**。复验 followTextVisible=true。
2. **P1 光标进表格 inline 未跳过**：cell 内 `**`/`` ` `` 仍被 inline 装饰隐藏，非完整还原。修：inline ViewPlugin 对 `Table` `return false`。
3. **P1 quote 跨文档串**：切文档不清空。修：shell `useEffect([documentId])` 清空 quotedContext。
4. **P1 选区无长度上限**：Ctrl+A 整篇进 goal。修：handleAddToChat 截断 4000 字 + 省略号。
5. **P2 转义管道 `\|`**：splitTableRow 按"未转义 |"切分 + 还原 `\|`→`|`。复验 escapedPipeCell=true、cellCount=3。
6. **P2 按钮文案硬编码中文**：改 i18n prop（`canvas.addToChat`，en/zh）。

**保留 / 决策记录：**
- **Mod-l（Ctrl/Cmd+L）保留**——用户明确要求该快捷键；`preventDefault:true` 让聚焦的编辑器优先于浏览器地址栏。codex 建议的 Mod-Shift-L 不采用（违用户意图），浮动按钮作为无冲突的补充入口。
- 生产 follow-up（记录）：表格基于 Lezer cell range 而非 `split('|')`（更鲁棒）；quote 改结构化 selected-context 字段 + 带 source doc id；超长选区结构化截断提示。

## 总结

F1 表格渲染 + F2 选区加入对话两功能落地，codex 复审 4 P1 + 2 P2 当场修复并复验（表格边界 followText/escapedPipe、F2 浮动按钮 + Ctrl+L + 引用 chip）。
