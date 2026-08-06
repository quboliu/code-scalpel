# 05 交付总结与闭环

- Task ID: 202605310837-doc-live-table-and-add-to-chat
- 日期: 2026-05-31
- 状态: 代码侧闭环，待合并 main + 部署

## 变更说明

doc workbench 两项功能增强：

- **F1 Live Preview 表格渲染**：表格不再显示为裸 markdown。`markdown-live-preview.ts` 加 `TableWidget`（block widget，渲染 HTML 表 + 对齐 + cell 内联 + 防 XSS）+ `tableField`（StateField，CM6 不允许 ViewPlugin 提供 block 装饰）；光标进表格还原 markdown 编辑。
- **F2 选区加入对话（Cursor 式）**：`MarkdownLiveEditor` 加 `Mod-l`（Cmd/Ctrl+L）+ 选区浮动按钮 → 选中文本作引用，经 DocCanvas/Shell/DocAiRail 显示为 composer 上方可删引用 chip，发送时并入 goal。

## 验证

真页面 + chromium 全部通过：F1 表格渲染/点击还原/表格后文本可见/转义管道；F2 浮动按钮 + Ctrl+L + 引用 chip。tsc exit 0。详见 04。

## codex 复审

4 P1（表格隐藏文本/inline 未跳过/quote 跨文档/选区无上限）+ 2 P2（转义管道/文案 i18n）当场修复并复验。XSS 安全已确认。Mod-l 按用户明确要求保留。

## Follow-up（已登记）

- 表格基于 Lezer cell range 而非 `split('|')`（更鲁棒，处理复杂 GFM）。
- F2 quote 改结构化 selected-context 字段（带 source document id + 长度上限提示），替代当前并入 goal 文本。
- 表格 widget 点击进入支持定位到具体 cell（当前定位到表格首）。

## 闭环结论

两功能代码侧完成、真页面验证、codex 复审硬化。待合并 main + `ops/rebuild.sh frontend` 部署。
