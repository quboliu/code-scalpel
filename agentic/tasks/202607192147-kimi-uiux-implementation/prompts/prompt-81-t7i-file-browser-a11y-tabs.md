# Kimi K3 自主实施包：T7-I / P09 文件浏览器键盘、标签现场与帮助

任务编号：`202607192147-kimi-uiux-implementation`。这是一个**新的、独立的 K3 session**。请先读本 prompt 与白名单源码，再在本次 session 内自主完成实现、测试和报告；不要只给建议或计划。

## 冻结事实与目标

- 当前工作分支：`feat/202607192147-kimi-uiux-lane-c-t7i-file-browser`；基线为正式集成提交 `3ddb5c4`。`main` 和 `origin/main` 的冻结 SHA 是 `1e61a82a0959e99349fcc75ad23395fdf8ce41a6`，绝不可触碰。
- 这是 P09 `/codesets/[id]/files` 的 **T7-I**，仅实现评审 #5 与 #6：文件树键盘/a11y、标签现场保持、只读 CodeMirror history 清理、`?` 快捷键帮助。
- T3-C 已完成树/内容 loading-error-retry；T7-H 已完成可调侧栏、移动 drawer、沉浸模式、页面局部主题与空态发现性。两者一律不是本批范围，不能重做、回退或顺手调整。
- 当前文件树是 `Virtuoso` 虚拟列表，`FileTreeItem` 是按钮；`useFileBrowserPage` 已拥有 URL、tabs、palette/quick-open、快捷键、读写 query 和路由契约；`CodeMirrorViewer` 是只读 EditorView，但目前带 `history()`/`historyKeymap`；`FileBrowserViewport` 是 CodeMirror 唯一调用点；`page.tsx` 可作为帮助 dialog 的最小宿主。
- Studio `FileTree` 与 `studio-file-tree-a11y.test.tsx` 是可只读借鉴的树键盘语义先例，不可复制 Studio 业务或修改 Studio。

## 只读范围

只能读取下列文件及它们的直接类型/导入依赖；先阅读再编辑：

1. `src/components/file-browser/file-tree.tsx`
2. `src/components/file-browser/file-tree-item.tsx`
3. `src/components/file-browser/types.ts`
4. `src/components/file-browser/utils.ts`
5. `src/components/file-browser/tab-bar.tsx`
6. `src/components/file-browser/command-palette.tsx`
7. `src/components/file-browser/use-file-browser-store.ts`
8. `src/components/file-browser/codemirror-viewer.tsx`
9. `src/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page.ts`
10. `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport.tsx`
11. `src/app/(dashboard)/codesets/[id]/files/page.tsx`
12. `src/components/ui/dialog.tsx`
13. `src/__tests__/studio/studio-file-tree-a11y.test.tsx`（只作语义/测试惯例）
14. `src/__tests__/codesets/file-browser-uiux.test.tsx`、`src/__tests__/file-browser-loading-error.test.tsx`
15. `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 的 T7-I 行，以及本 prompt。

只在确有新可见文案、而现有 `t()` key 不能准确表达时，额外只读 `messages/en.json` 与 `messages/zh.json`。六语 message 文件本批不可编辑。

## 唯一写入白名单

可编辑且只能编辑：

1. `src/components/file-browser/file-tree.tsx`
2. `src/components/file-browser/file-tree-item.tsx`
3. `src/components/file-browser/codemirror-viewer.tsx`
4. `src/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page.ts`
5. `src/app/(dashboard)/codesets/[id]/files/_components/FileBrowserViewport.tsx`
6. `src/app/(dashboard)/codesets/[id]/files/page.tsx`（**只可**增加 `?` 帮助 dialog 的最小宿主/props；不得触碰 T7-H 的 resizable、drawer、沉浸、token、空态逻辑）
7. 新建或编辑一个专属测试：`src/__tests__/codesets/file-browser-t7i-a11y-tabs.test.tsx`
8. `agentic/tasks/202607192147-kimi-uiux-implementation/requests/lane-c-i18n.md`（仅当确有缺失可见文案时，追加六语 key 建议；不得编辑任何 `messages/*.json`，也不得在产品代码调用尚未存在的 key）
9. 新建 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7i-file-browser-a11y-tabs.md`

`page.tsx` 与 `FileBrowserViewport.tsx` 的白名单是为跨组件传递帮助/现场恢复的最小接口而开；不要为便利而改它们任何无关路径。若你判断无法在这些文件内根治，应停止并在报告说明，不得扩白名单。

## 必须交付的产品行为

### A. 文件树语义与键盘（P09 #5）

1. 可见文件树有可访问名称的 `role="tree"`；每个可见节点是 `role="treeitem"`，具备正确的 `aria-level`、`aria-selected`；目录且仅目录有正确的 `aria-expanded`。
2. 采用 roving tabindex：可见节点中**恰有一个** `tabIndex=0`，初始优先当前已选文件，否则首个可见节点。筛选、展开/收起、选中路径改变、虚拟列表重渲染后均不得留下零个或多个 tab stop。
3. 键盘语义需与 Studio 已验收先例相等：↑/↓ 在可见节点移动；→ 展开目录、已展开时进第一个子项；← 回父项、已展开目录时收起；Home/End 首尾；Enter/Space 选择文件或切换目录。输入框及其它可编辑/交互元素不得被树快捷键劫持。
4. 虚拟列表必须给 treeitem 正确、稳定的 `aria-setsize` 与同级 `aria-posinset`。为防焦点行被 Virtuoso 过早卸载，使用与库 API 相容的 viewport/range 策略（计划要求 `increaseViewportBy`/`rangeChanged` 级别的保护），并确保焦点移动后 DOM 焦点真实落在目标 treeitem。
5. 对仅树键盘的非破坏性状态变化，必须提供简短 `role="status"` 反馈（例如目录展开/收起或已选择的文件）；不要造新的 toast 系统。

### B. 标签现场恢复与只读编辑器（P09 #6）

1. 在同一浏览器页面 session 中，为每个 tab id 保留至少 `{scrollTop, anchor}`，切换 tab 后恢复该 tab 的代码滚动位置与选择锚点；首次打开仍遵从既有 `line`/`col` 深链。关闭、重排、预览转固定 tab 不得串台、破坏 URL 或错误恢复到另一个同名文件。
2. CodeMirror 保持单一 EditorView 生命周期（不靠把 viewer 加 `key` 重建来“恢复”）。可在白名单组件之间加必要的显式 props，但不可改 Zustand store/API/router 契约。
3. 只读 viewer 移除 `history()` 和 `historyKeymap`；保留必要的搜索、选择、F12、Shift+F12 与原有只读行为。

### C. `?` 快捷键帮助

1. 当焦点不在 input/textarea/select/contenteditable/CodeMirror 编辑区时，按 `?` 打开真实、可关闭、焦点管理正确的快捷键帮助 dialog；Esc 与关闭按钮关闭且不泄漏给沉浸模式等外层快捷键。
2. 帮助必须实际列出本页仍有效的快捷键（至少 Ctrl/Cmd+Shift+P、Ctrl/Cmd+P、Ctrl/Cmd+B、Ctrl/Cmd+W、Ctrl/Cmd+Tab、`?`、Esc），并按现有 locale 显示中文/英文。尽量复用已有 `t()` key；如无准确 key，可延续本页既有的 locale 二元文案模式，同时在 `requests/lane-c-i18n.md` 追加待统一收编的六语 key 建议，不能调用不存在 key。
3. 不得在文本输入、搜索框、命令面板或 CodeMirror 获焦时抢走 `?` 输入；不要破坏现有 palette、quick open、Esc、Ctrl/Cmd 快捷键和 T7-H 捕获阶段 Escape 逻辑。

## 测试与证据

1. 在本批专属测试中使用 deterministic mock，覆盖：树 ARIA、roving tabindex、上述完整键盘路径、筛选态、输入不劫持、虚拟化 props/焦点保护；至少两个 tab 的 scroll/anchor 恢复不串台；只读 CodeMirror 配置无 history；`?` 在非文本焦点打开 dialog、在文本入口不触发、Esc 正确关闭。
2. 不使用真实后端、浏览器、网络、服务或端口。不要运行任何测试；Codex 会在你结束后运行它们。
3. 报告必须逐项映射 P09 #5/#6，列实际改动、键盘矩阵、现场恢复机制、限制/风险、测试覆盖、确切未触碰的 T3-C/T7-H 范围和任何 i18n request。不得写“已运行”任何你没有运行的命令。

## 严格禁止

- 禁止 Git 的任何写操作（commit/push/rebase/merge/branch/checkout/reset/stash/tag/worktree）以及 Git 读操作也无需执行；Codex 负责。
- 禁止运行 npm/node/pnpm/yarn、Vitest、lint、typecheck、build、Playwright、Docker、dev server、部署、浏览器、网络请求或任何端口操作，特别是 `:3000`。
- 禁止委派子 agent、读取其它仓库、读取凭证、写 `main`、修改 package/lock/config/API/messages/共享 Drawer/constants/topbar store/Profile/Studio/图谱或任何其它路由。
- 禁止开始 T7-J、T8、T9 或修改本批白名单外文件。

## 完成时的自检与最终回复

完成编辑后只做静态自检（不运行命令也不做 Git 操作）：逐项对照本 prompt，确认每个写入文件在白名单内，检查没有 TODO/TBD/占位实现或未决 “A/B” 方案。然后停止，最终回复只列：改动文件、P09 #5/#6 逐项落实、测试文件覆盖、报告路径、任何无法在白名单内解决的事实。不要继续下一批。
