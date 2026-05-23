你是资深架构与代码评审专家。批判性评审一个 Next.js + Go 项目分支的实施成果。**只读评审、不改任何文件**。

## 评审对象

我已经把你需要看的关键文件路径给清楚。请用文件读取工具按需打开它们，不要凭印象推断。

你**当前工作目录就在分支 worktree**：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign`。

设计文档（对照审）：
- `docs/change/202605221327-space-module-redesign/03-design.md`
- `docs/change/202605221327-space-module-redesign/06-review-feedback.md`

新增/修改的关键代码：
- 后端：`internal/models/project_space.go`、`pkg/api/space/{dto,handler,service}.go`、`internal/bootstrap/migrate_space_item_indexes.go`、`cmd/server/main.go`
- 前端：`web/app/src/app/(dashboard)/codesets/[id]/space/` 整树（`page.tsx`、`_components/*`、`_hooks/*`、`_lib/*`）
- 前端 API：`web/app/src/lib/api.ts`

## 评审重点（逐项核查、给出明确结论）

### 1. 后端文件管理（高风险，重点审）
- `DeleteItem` 是否对**整棵子树**做系统文件保护（任一后代 `profile_role != ''` 或 `profile_group_id != nil` 都整体拒绝）？只查根节点不合格。
- `RenameItem` 目录级联：是否事务 + 行锁内同步更新自身与所有后代的 `path`、`name`、`parent_id`、`updated_by`、`updated_at`？只改 path 不算。
- 乐观锁：DELETE 与 rename 是否都接受 `expected_revision_id`，冲突返 409？
- 部分唯一索引迁移：`(project_id, path) WHERE deleted_at IS NULL`，是否幂等？有回滚？
- 错误码命名是否统一（`space_protected_item` / `space_conflict` / `space_target_exists` / `space_not_found` / `space_invalid_path`）？

### 2. 前端 Markdown Live Preview
- `_components/editors/MarkdownEditor.tsx` 的 Live 模式是否真的用了 `_lib/markdown.ts` 的 `valueToMarkdown`（基于 `@udecode/plate-markdown` 的 `MarkdownPlugin`）？**禁止**有损 `valueToPlainText` 或裸文本拼接。
- 有没有 Markdown 往返 golden test？

### 3. 前端 Diagram 复用
- `_components/editors/DiagramEditor.tsx` 是否**只 import** 复用 draw 模块组件（`DrawIoCanvas`/`ExcalidrawCanvas`/`CodeEditorPanel`/`PreviewPanel`/`registry`）？draw 模块本体**未被修改**？
- 切换文件 `key={itemId}` remount？autosave 防环路？
- 空文件 / 非法 JSON-XML 降级？

### 4. SVG XSS
- `_components/editors/ImageViewer.tsx` 渲染 svg 是否用 `DOMPurify.sanitize`？SSR 兼容（DOMPurify 仅浏览器）？

### 5. CSV 双模式
- `CsvEditor.tsx` 文本/表格双向同步？引号转义/CRLF 走 `_lib/csv.ts` 统一 serde？

### 6. 设计偏离 / 遗漏
- 与 `03-design.md` 第三章组件树、第五章编辑器形态的任何偏离。
- codex 评审 10 条修订项（特别 5 个【阻塞】）是否逐条在代码里有落实？
- 04-verification.md 是否产出？是否如实写明失败项？

## 输出要求

**严格、具体、可验证**。每条意见必须：
1. 标【阻塞】/【建议】/【可选】严重度
2. 给出**具体 file:line 引用**作为证据（凭印象推断的意见会被驳回）
3. 给出修正方向

不要列宽泛的「建议加注释 / 增强可读性 / 美化 UI」之类无效意见。只要硬伤、错漏、风险。

最后一段：「总体结论：可以合入 / 修订后可合入 / 不可合入」。
