# 实施任务（续 2）：完成 Space 模块前端

你是代码实施 agent，在 git worktree 工作区 `feat/space-module-redesign` 分支。上一轮因 spark 用量限额中断，前端主体未完成。本轮恢复后续写前端。

## 当前状态（必读）

**已完成并待提交的改动（不要重做）：**

- 后端 Phase 3 已完成：
  - `pkg/api/space/{dto.go,handler.go,service.go}` —— `DeleteItem` / `RenameItem` + 子树系统文件保护 + 乐观锁 + 级联 rename。
  - `internal/bootstrap/migrate_space_item_indexes.go` —— 部分唯一索引迁移。
  - `cmd/server/main.go` —— 已接入迁移。
  - `web/app/src/lib/api.ts` —— `mkdir/rename/delete` API 已加。
  - 后端 `go build ./...` 已通过。
- 前端骨架部分文件已建（**不要覆盖**）：
  - `_hooks/use-space-tree.ts`、`use-space-tabs.ts`、`use-space-file.ts`
  - `_lib/csv.ts`、`file-kind.ts`、`markdown.ts`、`path.ts`、`diagram-adapter.ts`
  - `_components/outline/space-outline.tsx`
  - `_components/states/space-states.tsx`

**已 revert 不要再改：**

- `web/app/src/app/(dashboard)/draw/components/CodeEditorPanel.tsx` 已恢复原状。**`draw` 模块本身不允许修改**，如需 Markdown 双栏滚动同步，**用组合/包装**（Space 自己包一层组件监听 scroll 事件）而不是改 `CodeEditorPanel`。

## 本轮必须完成的缺口

### 前端 `_components/` 主体

按 `03-design.md` 第 3.1 节组件树补齐：

- `_components/SpaceShell.tsx` —— **必须创建**。三栏布局编排 + 选中文件/标签状态。`page.tsx` 现在已经只是 `<SpaceShell projectId={id} />`，它必须存在。
- `_components/sidebar/SpaceSidebar.tsx` + `SpaceTree.tsx` + `SpaceTreeNode.tsx` —— 文件树（含右键菜单、内联重命名、拖拽移动调用 `api.space.rename`、删除二次确认调用 `api.space.delete`）。
- `_components/workspace/SpaceTabs.tsx`、`SpaceToolbar.tsx`、`SpaceEditorHost.tsx` —— 多标签、子工具栏（面包屑 + 模式切换胶囊 + 操作组）、按 `file_kind` 路由到编辑器。
- `_components/editors/MarkdownEditor.tsx` —— Markdown 三模式（双栏 / Live / 阅读）：
  - 双栏：Monaco 源码 + `MarkdownView` 预览（来自 `@/components/doc-collection/MarkdownView`），滚动同步用**组合方式**实现（不要改 draw 的 `CodeEditorPanel`）。
  - Live：用 `@udecode/plate-markdown` 的 `MarkdownPlugin` **可靠序列化**，**禁止**复用 `PlateEditor.tsx` 的有损 `valueToPlainText`。补 markdown 往返 golden test（在 `web/app/src/__tests__/` 下）。
  - 阅读：仅 `MarkdownView`，居中收窄。
- `_components/editors/CsvEditor.tsx` —— 双模式：文本（Monaco 或轻量 textarea）/ 可编辑表格（基于 `_lib/csv.ts`，单元格双击编辑、Tab/Enter、行列增删）。
- `_components/editors/DiagramEditor.tsx` —— `.drawio` / `.excalidraw` / `.d2`：复用 `draw/components/canvas/DrawIoCanvas`、`ExcalidrawCanvas`、d2 引擎 + `PreviewPanel` + `CodeEditorPanel`（**只 import 使用，不修改**）。落实 03 第 5.3.1 节适配层细则（`key={itemId}` remount、防环路、空文件默认模板、非法内容降级、大文件提示）。
- `_components/editors/ImageViewer.tsx` —— `.svg` / `.png` / `.jpg`：缩放/平移/棋盘格透明背景。SVG 渲染必须用 `DOMPurify`（项目已内置）清洗，防止 XSS（03 第 15 章）。

### 修补点

- `_lib/diagram-adapter.ts` 之前 import 了不存在的 `spaceDiagramKinds`（小写），应与 `_lib/file-kind.ts` 的导出对齐（`SpaceDiagramKind` 类型 + 一份运行时常量或类型守卫）。
- `page.tsx` 已经是 `<SpaceShell />`，确保 SpaceShell 创建后整链通过 `tsc --noEmit`。

## 铁律

1. 不切分支、不碰 main、不 `git push`。**本轮不要 `git commit`** —— 由编排方在你完成后构建验证并提交。
2. **不修改 `draw` 模块**任何文件（包括 `CodeEditorPanel.tsx`、画布组件、引擎适配器）。只 import 使用。
3. Go 工具链在 `/usr/local/go/bin/`，如需用 `export PATH=$PATH:/usr/local/go/bin`。
4. 落实 codex 评审的 5 个阻塞项（已在 `03-design.md` 第十二章、`06-review-feedback.md` 列出）。后端阻塞项 #2-#5 已落实（你只需对前端的 #1 Plate 序列化负责）。

## 收尾

- 跑 `cd web/app && npx tsc --noEmit` 确保前端类型通过。
- 跑 `cd web/app && npm run lint`（如有）。
- 更新 `docs/change/202605221327-space-module-redesign/04-verification.md`：按 03 第十一章测试清单如实记录（含失败项）。
- 最后告诉编排方：本轮改了哪些文件、tsc 是否通过、还有什么待办。

开始：先 `tsc --noEmit` 看现状报错，再按上面列表把缺口写齐。
