# 我（Claude）的自审意见

## 评审对象

`feat/space-module-redesign` 分支 `5b7fe99..d311656`（Phase 1 + Phase 1.5/2/3 实施），共 30 文件、+3272/-395 行。

## 阻塞项

### A1 【阻塞】MarkdownEditor split↔live 状态不同步
- 位置：`_components/editors/MarkdownEditor.tsx:42-44`
- 现象：Live 模式 Plate 编辑器通过 `useEffect(..., [editor, content])` 把 `editor.children = parseMarkdownToValue(editor, content)` —— 只跟 `content`（文件原值）同步，不跟 `draft`（草稿）同步。
- 后果：在 split（Monaco 双栏）模式下修改 draft，切到 live 模式，编辑器看到的还是文件原值，**用户改了一半的内容会"被回退"显示**。反过来 live → split 的 draft 是正确的（因为 split 直接读 draft）。
- 修正方向：把 Live 的 useEffect 改为 `[editor, draft]`，初始化时 `parseMarkdownToValue(editor, draft || content)`；或者跨模式时统一以 draft 为单一事实源，content 只在首次 mount 用。

### A2 【阻塞】Markdown 往返 golden test 缺失
- 位置：`web/app/src/__tests__/`（应有却没有）
- 设计依据：`03-design.md` 5.1.1 与 codex 评审 #1 都明文要求「补 Markdown 往返 golden test，断言关键语义不丢」。
- 实测：`__tests__` 目录下无 markdown round-trip 测试文件。
- 修正方向：补 `web/app/src/__tests__/lib/space-markdown-roundtrip.test.ts`，断言标题/列表/粗体/斜体/代码块/链接/表格在 `parseMarkdownToValue → valueToMarkdown` 后保真。

### A3 【阻塞】04-verification.md 缺失
- 位置：`docs/change/202605221327-space-module-redesign/04-verification.md`（应产出，未产出）
- 依据：`CLAUDE.md` 工作流第五步、`03-design.md` 第十一章。
- 修正方向：补 04-verification.md 如实记录 go build / tsc / 各项测试结果，**含失败项**。

## 建议项

### B1 【建议】后端 DeleteItem / RenameItem 单元测试缺失
- 位置：`pkg/api/space/`（应有 *_test.go，未见）
- 依据：codex 评审 #10、`03-design.md` 第十一章。
- 修正方向：补 `pkg/api/space/service_test.go`，覆盖：目录递归删除、子树系统文件保护、级联 rename（path/name/parent_id）、乐观锁冲突、软删除后同名重建（验证部分唯一索引迁移）。

### B2 【建议】DiagramEditor Excalidraw 序列化未走 draw 的 serde
- 位置：`_components/editors/DiagramEditor.tsx:130-134`
- 现象：`onChange` 用 `JSON.stringify(data, null, 2)` 直接序列化。draw 模块有现成的 `serializeExcalidraw`（`draw/lib/engines/excalidraw-serde.ts`），格式更规范。
- 修正方向：`import { serializeExcalidraw } from '@/app/(dashboard)/draw/lib/engines/excalidraw-serde'`，`setDraft(serializeExcalidraw(data as any))`。

### B3 【建议】CSV 表格模式大文件无虚拟化
- 位置：`_components/editors/CsvEditor.tsx:42`
- 现象：`showLargeHint = rows.length > 1000` 只是个提示标志，未做虚拟滚动。
- 后果：超过几千行会 freeze 浏览器。
- 修正方向：行数超过阈值时只渲染前 N 行 + 提示；或引入轻量虚拟滚动。

### B4 【建议】文件树拖拽移动未实现
- 位置：`_components/sidebar/SpaceTreeNode.tsx`、`SpaceTree.tsx`
- 现象：grep 不到任何 `onDrag`/`onDrop`；右键菜单与内联重命名 OK，但 DnD 移动设计 Phase 3 项缺失。
- 修正方向：补 HTML5 DnD，drop 时调用 `api.space.rename(projectId, fromPath, joinPathWithName(targetDir, name))`。

### B5 【建议】RenameItem 不自动创建目标父目录
- 位置：`pkg/api/space/service.go:520+`
- 现象：移动到不存在的父目录返回 `ErrInvalidPath`。`CreateItem` 有 `ensureParentDirs` 自动建目录，rename 没有同等待遇。
- 修正方向：rename 时若目标父目录不存在，在同一事务内 `ensureParentDirs`，与 create 行为一致。

### B6 【建议】DiagramEditor Fit/100% 按钮对 drawio/excalidraw 失效
- 位置：`_components/editors/DiagramEditor.tsx:99-114`
- 现象：按钮只在 `fileKind === 'd2'` 时调用 `setFitReq` / `setResetReq`，对 drawio/excalidraw 是死按钮。
- 修正方向：按 fileKind 隐藏不适用按钮，或调用 DrawIoCanvas/ExcalidrawCanvas 的对应 API（如果它们暴露了的话）。

### B7 【建议】Migration 启动每次 DROP+CREATE
- 位置：`internal/bootstrap/migrate_space_item_indexes.go`
- 现象：每次 server 启动都 `DROP INDEX IF EXISTS` + `CREATE UNIQUE INDEX`，幂等但每次重建索引开销不小（项目数据量大时阻塞启动）。
- 修正方向：先 query `pg_indexes` 看索引是否已是 partial，是则跳过。

## 可选项

### C1 【可选】ImageViewer 无 zoom/pan
- 位置：`_components/editors/ImageViewer.tsx`
- 设计原话："如时间允许"。本轮未做，列为后续。

### C2 【可选】`valueToMarkdown` 中 `editor.children = value` 的预 mutation
- 位置：`_lib/markdown.ts:90`
- 现象：序列化前显式赋值 `editor.children`。如果 `serializeMd(editor, { value })` 本身就读 `value` 参数，这行是冗余的。
- 修正方向：可去除验证；不去也不致命。

## 通过项（确认无问题）

- 后端 `DeleteItem` / `RenameItem` 都做了**整棵子树**系统文件保护（`ensureNoSystemItems(subtree)`，含 `profile_role != ''` 或 `profile_group_id != nil`）。
- `RenameItem` 在事务 + `clause.Locking{Strength: "UPDATE"}` 行锁内级联更新自身与所有后代的 `path`、`name`、`parent_id`、`updated_by`、`updated_at`。
- 乐观锁 `expected_revision_id` 对 DELETE 与 rename 文件类型都生效，冲突返 `409 space_conflict`。
- 错误码统一（`space_protected_item` / `space_conflict` / `space_target_exists` / `space_not_found` / `space_invalid_path`）。
- 部分唯一索引迁移 `(project_id, path) WHERE deleted_at IS NULL` + 回滚函数 `RollbackSpaceItemPathIndex` 齐备。
- MarkdownEditor Live 模式确实用了 `plate-markdown` 的 `serializeMd`（非 `valueToPlainText`）—— codex 评审 #1 已落实。
- DiagramEditor 只 import 复用 draw 模块组件，未修改 draw 模块本身；`key={itemId}` remount、autosave 内容相等检查、非法 JSON/XML 降级（`SpaceErrorState`）齐全。
- ImageViewer SVG 走 `DOMPurify.sanitize({ USE_PROFILES: { svg: true, svgFilters: true } })`，SSR 兼容（`typeof window === 'undefined'` 返空）。
- CsvEditor 文本/表格双向同步走 `parseCsvContent` / `stringifyCsvContent`，引号转义/CRLF 统一在 `_lib/csv.ts`。
- 整体确实拆成 `_components/_hooks/_lib`，`page.tsx` 缩为 11 行薄壳，没回到单文件巨石。
- `go build ./...` ✅、`tsc --noEmit` ✅。

## 总体结论

**修订后可合入**。3 个阻塞项必须修：MarkdownEditor 双模式 draft 同步、Markdown 往返 golden test、04-verification.md。建议项可分批后续，但 B1（后端单测）应尽快补，否则没有质量回归保障。
