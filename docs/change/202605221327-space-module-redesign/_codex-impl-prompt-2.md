# 实施任务（续）：Space 模块重新设计 Phase 1.5 / 2 / 3

你是代码实施 agent，当前在 git worktree 工作区，分支 `feat/space-module-redesign`。Phase 1 已由上一轮完成并提交（commit `7bf64b9`：文件类型扩展 + 三栏壳 + d2 接入）。本轮继续推进 Phase 1.5 → 2 → 3。

## 铁律

1. 只在当前 worktree 目录内工作。禁止切换分支、禁止碰 main、禁止 `git push`。
2. **本轮不要执行 `git commit`** —— 改完代码即可，由编排方（orchestrator）统一构建验证后提交。你只管把代码改对、改完整。
3. 遵循仓库 `CLAUDE.md`：落盘文档新加坡中文；调试靠证据。
4. Go 工具链在 `/usr/local/go/bin`，如需后端构建先 `export PATH=$PATH:/usr/local/go/bin`，再 `go build ./...` / `gofmt -w`。

## 设计依据（务必先读）

- `docs/change/202605221327-space-module-redesign/03-design.md` —— 主依据。
- `docs/change/202605221327-space-module-redesign/06-review-feedback.md` —— codex 评审 10 条修订项。

## 本轮任务

按 `03-design.md` 第十三章推进，逐 Phase 完成：

### Phase 1.5 — 画布与表格
- drawio / excalidraw 画布接入：复用 `draw/components/canvas/DrawIoCanvas.tsx`、`ExcalidrawCanvas.tsx`，落实 03 第 5.3.1 节画布适配层细则（`key` remount、autosave 防环路、空文件默认模板、非法内容降级）。
- CSV 可编辑表格模式：03 第 5.2 节双模式（文本 / 表格），表格双向同步。

### Phase 2 — Obsidian 增强
- Markdown 三模式中的 Live Preview：用 `@udecode/plate-markdown` 的 `MarkdownPlugin` 序列化，**禁止**复用 `PlateEditor.tsx` 的有损 `valueToPlainText`；补 Markdown 往返 golden test（03 第 5.1.1 节）。
- 右栏大纲、双栏滚动同步。

### Phase 3 — 文件管理（P 级）
- 后端：`project_space_items` 的 `(project_id, path)` 唯一索引迁移为部分唯一索引 `WHERE deleted_at IS NULL`（附回滚脚本）；新增 `DELETE /items`、`POST /items/rename`，严格落实 03 第 6.4 节：子树系统文件保护、目录 rename 级联 `path/name/parent_id`、乐观锁 `expected_revision_id`、统一错误码。
- 前端：文件树右键菜单、内联重命名、拖拽移动、删除二次确认、空/载/错状态。

## 架构要求（重要）

Phase 1 把逻辑都堆在 `space/page.tsx`。本轮新增功能时，**必须按 03 第 3.1 节的组件树重构**：把 `page.tsx` 拆成 `_components/`（SpaceShell、sidebar、workspace、editors、outline、states）、`_hooks/`、`_lib/`，避免单文件巨石。`page.tsx` 最终只做薄壳。

## 收尾

- 每完成一个 Phase，在对话里明确汇报该 Phase「改了哪些文件、是否自测通过」，方便编排方分阶段构建验证与提交。
- 全部完成后产出/更新 `docs/change/202605221327-space-module-redesign/04-verification.md`（按 03 第十一章测试清单，如实记录，含失败项）。
- 某 Phase 受阻就记录阻塞点、完成可做部分、继续后续 Phase，不要假装完成。

开始：先读 `03-design.md` 与 `06-review-feedback.md`，再从 Phase 1.5 实施。
