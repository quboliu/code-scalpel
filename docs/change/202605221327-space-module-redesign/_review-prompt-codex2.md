你是资深架构与代码评审专家。批判性评审一个分支的实施成果（已落地代码 + 已写文档），只读不改任何文件。

## 评审对象

仓库分支 `feat/space-module-redesign`，**评审 5b7fe99..HEAD 的全部变更**（即设计文档 commit 之后的实施 2 个 commit：Phase 1 + Phase 1.5/2/3）。

先执行 `git diff --stat 5b7fe99..HEAD` 看整体规模，再细读关键文件。

## 设计依据（对照审）

- `docs/change/202605221327-space-module-redesign/03-design.md` —— 最终方案，第十二章列了 codex 评审 10 条采纳项。
- `docs/change/202605221327-space-module-redesign/06-review-feedback.md` —— 评审采纳明细。

## 评审重点（请逐项核查并出明确结论）

### A. 后端正确性
1. `pkg/api/space/service.go` 的 `DeleteItem` 是否真做了「整棵子树系统文件保护」（任一后代 `profile_role != ''` 或 `profile_group_id != nil` 即整体拒绝）？
2. `RenameItem` 目录级联是否在事务+行锁内**同步更新自身与所有后代的 `path`、`name`、`parent_id`、`updated_by`、`updated_at`**？只改 path 不改 parent_id 不算合格。
3. 乐观锁 `expected_revision_id` 是否对 DELETE 和 rename 都生效，冲突返回 409？
4. `internal/bootstrap/migrate_space_item_indexes.go` 是否把 `(project_id, path)` 改为 `WHERE deleted_at IS NULL` 的部分唯一索引？是否幂等？有没有回滚脚本/降级路径？
5. 错误码是否统一（`space_protected_item` / `space_conflict` / `space_target_exists` / `space_not_found` / `space_invalid_path`）？HTTP 状态对应是否合理？
6. 鉴权（仅 owner 可写）是否在 DELETE / rename 路径上一致执行？

### B. 前端正确性
1. `_components/editors/MarkdownEditor.tsx` 的 Live 模式是否用 `_lib/markdown.ts` 的 `valueToMarkdown`（即 `plate-markdown` 序列化）？**禁止**任何 `valueToPlainText` 或裸 `node.text` 拼接。
2. `_components/editors/DiagramEditor.tsx` 是否**仅 import**复用 `draw/components/canvas/{DrawIoCanvas,ExcalidrawCanvas}`、`draw/components/CodeEditorPanel`、`draw/components/PreviewPanel`、`draw/lib/engines/registry`，**没有修改** draw 模块？切换文件时是否用 `key={itemId}` remount？autosave 是否防环路（写回 setDraft 前比对内容相等）？空文件/非法 JSON-XML 是否有降级？
3. `_components/editors/ImageViewer.tsx` 渲染 SVG 是否走了 `DOMPurify.sanitize(..., { USE_PROFILES: { svg: true, svgFilters: true } })`？SSR 兼容是否处理（DOMPurify 在浏览器才能跑）？
4. `_components/editors/CsvEditor.tsx` 文本/表格双模式是否双向同步（编辑表格→serialize 回 draft、改文本→re-parse 渲染）？引号转义、CRLF 是否走 `_lib/csv.ts` 统一 serde？
5. `_components/sidebar/SpaceTreeNode.tsx` 的删除是否 `window.confirm` 二次确认？rename 是否调用 `api.space.rename`？拖拽移动是否调用 `api.space.rename` 并传 `expected_revision_id`？
6. `_hooks/use-space-file.ts` 的乐观锁保存（带 `base_revision_id`）是否仍然保留？dirty/draft 状态是否正确？
7. 整体是否真的拆成了组件树（`_components/_hooks/_lib`），没有把逻辑都堆回 `page.tsx`？

### C. 设计偏离
1. 任何与 `03-design.md` 第三章组件树、第五章编辑器形态、第六章后端接口的偏离，列出来。
2. codex 评审 10 条修订项（特别是 5 个【阻塞】）有没有都在代码里看到？逐条对应。

### D. 安全 / 性能 / 测试
1. SVG / 图表渲染 XSS 风险面（`PreviewPanel` 用 `dangerouslySetInnerHTML`，本任务有没有沿用既有边界）。
2. CSV 表格模式大文件性能（行数无上限会不会卡死浏览器）。
3. Markdown 往返 golden test 是否存在（应在 `web/app/src/__tests__/` 下）？没有就标【建议】补。
4. 后端 DeleteItem/RenameItem 是否有单元测试？

### E. 遗留 / 缺口
- 04-verification.md 是否产出？内容是否如实记录（含失败项）？
- 任何 TODO / 占位 / 假装完成的迹象？

## 输出要求

结构化输出（中文）：
- 每条带【阻塞】/【建议】/【可选】标号
- 附 `file:line` 引用作为证据
- 最后一段「总体结论：可以合入 / 修订后可合入 / 不可合入」

请只评审、不修改任何文件。
