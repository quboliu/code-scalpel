# 实施任务：项目 Space 模块重新设计

你是代码实施 agent。你当前在一个 git worktree 工作区，分支 `feat/space-module-redesign`，工作根目录就是这个 worktree。任务：按既定设计方案实施「项目 Space 模块」的重新设计。

## 铁律

1. 你只能在当前 worktree 目录内工作。**禁止**切换 git 分支、**禁止**操作 main 分支或其它 worktree、**禁止** `git push`。
2. 严格遵循仓库根目录 `CLAUDE.md` 的工作流与约束：落盘文档用新加坡中文；commit message 用规定格式。
3. 必须先完整阅读设计文档再动手写代码。
4. 调试靠证据，不靠猜测（见 `CLAUDE.md` 调试纪律）。

## 设计文档（务必先读全）

- `docs/change/202605221327-space-module-redesign/03-design.md` —— 主实施依据，最终方案，已过 codex 评审修订。
- `docs/change/202605221327-space-module-redesign/01-requirements.md` —— 需求与验收标准。
- `docs/change/202605221327-space-module-redesign/02-current-state.md` —— 现状与可复用资产清单。
- `docs/change/202605221327-space-module-redesign/06-review-feedback.md` —— codex 评审采纳项，务必落实。

## 实施要求

- 严格按 `03-design.md` 第十三章「分阶段实施计划」推进：Phase 1 → Phase 1.5 → Phase 2 → Phase 3。
- **复用优先**：drawio / excalidraw / d2 / Monaco / Markdown 渲染必须复用 `draw`、`doc-collection` 既有实现（见 03 第 3.3 节），不得另起炉灶。
- **必须落实 codex 评审 5 个阻塞项**（见 03 第十二章、06 文档）：
  1. Markdown Live Preview 用 `@udecode/plate-markdown` 的 `MarkdownPlugin` 序列化，禁止复用 `PlateEditor.tsx` 的有损 `valueToPlainText`；补 Markdown 往返 golden test。
  2. `project_space_items` 的 `(project_id, path)` 唯一索引迁移为部分唯一索引 `WHERE deleted_at IS NULL`，附回滚脚本。
  3. 删除/重命名目录时整棵子树系统文件保护（任一后代 `profile_role != ''` 或 `profile_group_id` 非空则整体拒绝）。
  4. 目录 rename 在事务 + 行锁内级联更新自身与所有后代的 `path` / `name` / `parent_id` / `updated_*`。
  5. 删除/重命名加乐观锁 `expected_revision_id`，冲突返回 409。
- 每个 Phase 完成后必须：构建验证 + commit。
  - 后端构建：`go build ./...`
  - 前端构建：在 `web/app` 目录下 `npm run build`（或至少 `npm run lint` + `npx tsc --noEmit`）
  - commit message 格式：`<type>(space): <summary>` 空行 `task: 202605221327-space-module-redesign`
- 全部完成后产出 `docs/change/202605221327-space-module-redesign/04-verification.md`，按 03 第十一章测试清单如实记录每项构建/测试/验证结果（含失败项）。
- 若某 Phase 受阻：记录阻塞点、完成可做的部分、继续后续 Phase，不得假装完成。

## 范围边界

- 不改动 `draw` 模块本身；不改 profile-card 生成 pipeline 业务逻辑。
- 不引入对象存储实现。
- P 级改动（数据库部分唯一索引迁移、DELETE/rename 接口）按 03 第十、十四、十五章的回滚与安全要求实施。

开始：先通读设计文档，再从 Phase 1 实施。
