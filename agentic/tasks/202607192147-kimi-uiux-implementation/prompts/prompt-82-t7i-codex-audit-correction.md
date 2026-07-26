# Kimi K3 审计返修：T7-I 指针 roving 与六语 request 完整性

继续**同一 K3 session**的 T7-I 工作。Codex 已完成真实的定向 Vitest（3 files / 41 tests）、TypeScript 与目标 ESLint；它们通过，但源码审计发现以下两项必须由你修正的缺口。本 prompt 是本次续接的唯一写授权。

## 本次唯一写入白名单

仅允许编辑以下四个文件：

1. `src/components/file-browser/file-tree-item.tsx`
2. `src/__tests__/codesets/file-browser-t7i-a11y-tabs.test.tsx`
3. `agentic/tasks/202607192147-kimi-uiux-implementation/requests/lane-c-i18n.md`
4. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7i-file-browser-a11y-tabs.md`

禁止修改其它任何文件；禁止 Git、npm/node、测试、lint/typecheck/build、服务、端口、网络、浏览器、部署、subagent。不要重新实施或重排 T7-I 的其它部分，不要开始下一批。

## 必须修正

### 1. 指针路径必须同步 roving tabindex

当前 `FileTreeItem` 只通过 `onFocus` 调用 `onFocusItem`。treeitem 已从原生 `<button>` 换成带 `tabIndex` 的 `<div>`；不同浏览器中鼠标/触控点击一个 `tabIndex=-1` 的 div 不保证先获得焦点。因此点击另一行后，当前 tab stop 可能仍留在旧行，不符合 roving tabindex 的可预期指针路径。

- 在 `file-tree-item.tsx` 用最小、可访问的指针事件路径，在**按下/点击目标行时**调用既有 `onFocusItem(node.path)`；保持现有 click/double-click 的文件选择/目录切换行为，不得重复调用 mutation。
- 不得把组件改回 button，也不得改 FileTree、store、路由或其它文件。
- 在现有 T7-I 专属测试中新增回归：初始选中/roving 在一行，pointer/mouse 作用到另一可见 treeitem 后，该行成为唯一 `tabIndex=0`（并可断言后续键盘从它继续）；保持原有测试全部逻辑。

### 2. i18n request 必须是真正的六语建议

`requests/lane-c-i18n.md` 的 T7-I section 目前只有 English/华文，而 prompt 要求可供统一收编的**六语**建议。

- 将表格补成 en、zh、zh-TW、ja、ko、ru 六列（或等价的每 key 六语完整结构），为 T7-I 现有 15 个 `files.help.*` / `files.tree.*` key 全部填入自然、非空的对应文案。
- 仍然不得修改任何 `messages/*.json`，产品代码仍不得调用这些不存在的 key。
- 更新该 section 的说明，使其准确写明六语 proposal 已齐全。

### 3. 报告真实性

仅更新 T7-I report 中与上述返修有关的内容：追加 Codex 审计返修记录，明确说明 pointer roving 以及六语 request 何时、如何补齐；不要改写先前已核实的产品范围与测试事实，更不能声称你运行了任何命令。

## 完成条件

完成后停止。最终回复只列四个允许文件的具体改动、pointer roving 的根因与回归测试、六语 proposal 完整性、报告位置。不要运行任何命令，不要继续到 T7-J。
