# 三方评审合并意见

## 评审来源

- 我（Claude）：`_review-claude-self.md`
- agy（antigravity-cli，Gemini）：`_review-agy-raw.md`
- codex（独立进程，gpt-5.5 read-only 高推理）：`_review-codex2-raw.md`

每条意见**已逐项交叉验证**。agy 的两个独家阻塞均经我手动 grep 复核属实；codex2 的三个独家阻塞均经 sed/grep 复核属实。

## 阻塞项（9 条，必须修）

### A1 【阻塞】前端无任何保存触发器
- 抓到：agy ✅、codex2 ✅；我漏。
- 证据：`_hooks/use-space-file.ts:51,63` 定义了 `save` / `saveWithoutEmptyGuard`，但 `grep -rE "\.save\(|saveWithoutEmptyGuard|onSave|Ctrl\+S|keydown" web/app/src/app/(dashboard)/codesets/[id]/space/` 只返回定义、无调用方。`SpaceToolbar.tsx:116` 只渲染了 `<SaveStatus dirty saving />` 视觉徽标。
- 后果：用户编辑全部留在内存草稿，无法落库。整个 Space 编辑闭环断。
- 修正：
  1. `SpaceToolbar` 加显式「保存」按钮（disabled when !dirty || saving），点击调 `useSpaceFile().save()`。
  2. `SpaceShell` 加 `Ctrl+S` / `Cmd+S` 全局 keydown，调 save。
  3. `useSpaceFile` 加 debounce autosave（1500ms after last `setDraft`），可由 `useSpaceTabs` 当前 tab 控制是否启用。

### A2 【阻塞】前端 DELETE/rename 实际未传 `expected_revision_id`
- 抓到：codex2 ✅；我和 agy 漏。
- 证据：`api.space.delete/rename` 签名已有 `expectedRevisionId?` 参数，但 `SpaceShell.tsx:170-189` 调用 `renameItem({ fromPath, toPath })` / `deleteItem(path)` 均未传。后端乐观锁实现是真的（`service.go:353,430`），前端不传等于乐观锁形同虚设，多标签页/并发场景会脏覆盖。
- 修正：
  1. `useSpaceTree` 暴露 `getRevisionId(path)`（先读 `useSpaceFile` cache 或 `api.space.content`）；
  2. 调用 `deleteItem` / `renameItem` 时取活动文件 `revisionId` 一并传入；
  3. 收到 409 时 toast「文件已被他人修改，刷新后重试」。

### A3 【阻塞】拖拽移动（DnD）未实现
- 抓到：codex2 ✅；我标过 B4 建议；agy 漏。
- 证据：`SpaceTreeNode.tsx` 全文 grep 无 `onDrag`/`onDrop`/`draggable`。设计 Phase 3 明文要求。
- 修正：`SpaceTreeNode` 加 HTML5 DnD：`draggable={node.type === 'file'}` + `onDragStart` 携带 fromPath；目录节点 `onDragOver`/`onDrop`；drop 调 `api.space.rename(projectId, fromPath, joinPathWithName(targetDir, basename), expectedRevisionId)`。

### A4 【阻塞】空 `.drawio` / `.d2` 默认模板未注入到画布
- 抓到：codex2 ✅；我和 agy 漏。
- 证据：`DiagramEditor.tsx:120,153` 对 drawio 直接 `isValidXml(draft)`、对 d2 直接把 `draft` 给 `PreviewPanel`。`_lib/diagram-adapter.ts:100` 有 `normalizeDiagramSource(kind, src)` 能填默认，但仅在 excalidraw 分支被 `resolveSpaceDiagramState` 调用。
- 后果：新建空文件进画布 → drawio 走「文件损坏」错误态、d2 显示 No diagram。
- 修正：
  1. drawio 分支：渲染前 `const initial = draft.trim() ? draft : normalizeDiagramSource('drawio', '')`；
  2. d2 分支：同样取归一化后的源；
  3. excalidraw 已经覆盖。

### A5 【阻塞】上传到目录的路径拼接错误
- 抓到：codex2 ✅；我和 agy 漏。
- 证据：`SpaceShell.tsx:144-149` `handleUpload(file, parentPath)` 直接把 parentPath 作为 `path` 传 `api.space.upload(projectId, file, parentPath)`。`api.space.upload` 的第三参就是文件路径。上传后文件名变成目录路径，覆盖目录或建错路径。
- 修正：`const target = parentPath ? \`${parentPath}/${file.name}\` : file.name; api.space.upload(projectId, file, target)`。

### A6 【阻塞】MarkdownEditor split↔live 模式 draft 不同步
- 抓到：我 ✅；agy 和 codex2 漏。
- 证据：`MarkdownEditor.tsx:42-44` `useEffect(() => { editor.children = parseMarkdownToValue(editor, content) }, [editor, content])` —— deps 是 `content`（文件原值）不是 `draft`。
- 后果：用户在 split（双栏）编辑 draft → 切到 Live → Plate 显示文件原值，编辑被"回退"。
- 修正：依赖改为 `[editor, draft]`；或在切模式（外部传入的 mode prop 变化）时强制 reinit；统一以 draft 为 Live 模式的唯一源。

### A7 【阻塞】Markdown 往返 golden test 缺失
- 抓到：三方一致 ✅。
- 证据：`web/app/src/__tests__/` 下无 markdown roundtrip 测试。
- 设计依据：03-design.md 5.1.1 + codex 评审 #1 明文要求。
- 修正：补 `web/app/src/__tests__/space/markdown-roundtrip.test.ts`，覆盖标题/列表/粗体/斜体/代码块/链接/表格的 `parseMarkdownToValue → valueToMarkdown` 保真断言。

### A8 【阻塞】04-verification.md 缺失
- 抓到：三方一致 ✅。
- 修正：按 03 第十一章测试清单产出 `04-verification.md`，**如实**记录每项验证结果（含失败/未做项）。

### A9 【阻塞】05-delivery.md 与实施状态不一致
- 抓到：codex2 ✅。
- 证据：`05-delivery.md:7` 仍写「本轮性质：设计任务（不含代码改动）」，与已落地两个实施 commit 矛盾。
- 修正：A8 完成后，更新 `05-delivery.md` 闭环章节 —— 反映实施 commit、验证结果、遗留项。

## 建议项

### B1 【建议】后端软删除未级联清理 revisions
- 抓到：我 + agy + codex2 一致。
- 修正：在 `DeleteItem` 与 rename overwrite 分支内同步软删除（或加 `DeletedAt` 字段并删）`project_space_revisions`。

### B2 【建议】后端 DeleteItem/RenameItem 单元测试缺失
- 抓到：我 + codex2。
- 修正：补 `pkg/api/space/service_test.go`，覆盖：目录递归删除、子树系统文件保护、级联 rename（path/name/parent_id 一致性）、乐观锁冲突、软删除后同名重建。

### B3 【建议】CSV 表格模式大文件未虚拟化
- 抓到：我 + codex2。
- 修正：超过阈值（例如 1000 行）时截断渲染前 N 行 + 提示，或引入轻量虚拟滚动。

### B4 【建议】前端 API 未暴露 overwrite/dry_run
- 抓到：codex2 唯一。
- 修正：`api.space.rename` 加可选 `overwrite` / `dryRun` 参数；底层后端已支持。

### B5 【建议】ImageViewer SSR Hydration Mismatch
- 抓到：agy 唯一。
- 证据：`ImageViewer.tsx:16-20` SSR 渲染空串、客户端 useMemo 立即产出 SVG → 引发 React hydration mismatch 警告。
- 修正：用 `useState(false) + useEffect(() => setMounted(true), [])` 控制 SVG 仅在 mount 后渲染；或改用 `next/dynamic({ ssr: false })` 包装组件。

### B6 【建议】DiagramEditor Excalidraw 未走 draw 的 serde
- 抓到：我唯一。
- 修正：`import { serializeExcalidraw } from '@/app/(dashboard)/draw/lib/engines/excalidraw-serde'`，替换裸 `JSON.stringify(data, null, 2)`。

### B7 【建议】DiagramEditor 的 Fit/100% 对 drawio/excalidraw 失效
- 抓到：我唯一。
- 修正：按 fileKind 隐藏不适用按钮，或留待画布暴露 API 时再启用。

### B8 【建议】RenameItem 不自动创建目标父目录
- 抓到：我唯一。
- 修正：rename 时若目标父目录不存在，同事务 `ensureParentDirs`。

### B9 【建议】回滚仅 Go 函数，非可执行脚本
- 抓到：codex2 唯一。
- 修正：抽 SQL 到 `internal/bootstrap/sql/` 或 `scripts/migrations/space-path-index-rollback.sql`，运维可直接 psql 执行。

### B10 【建议】Migration 启动每次 DROP+CREATE
- 抓到：我唯一。
- 修正：先 query `pg_indexes` / `pg_index` 检查 partial 是否已就位，是则跳过。

### B11 【建议】d2 / graphviz / mermaid 渲染输出未清洗
- 抓到：codex2 唯一。
- 证据：`draw/components/PreviewPanel.tsx:121,276` 仍用裸 `dangerouslySetInnerHTML`。设计 15 章建议「同样对渲染结果做 DOMPurify 清洗」。
- 范围：属既有边界，由 draw 模块承载；本任务不擅自改 draw。
- 修正：暂作为后续待办（不在本轮 spark 返工范围）；在 04-verification.md 记录沿用既有边界的决策。

## 总体结论

**不可合入**，必须修订。3 名评审一致定为「不可合入」。
- 后端文件管理、级联、乐观锁、迁移、错误码、鉴权落实**优秀**。
- 前端**功能闭环断**：保存动作未接、DELETE/rename 乐观锁未传、上传路径错、空模板未注入、拖拽未接、Markdown split↔live 不同步。
- 测试/验证/闭环文档**全部缺位**。

下一步：派 codex `gpt-5.3-codex-spark` 按 A1–A9 + 关键 B1/B2 顺序返工。
