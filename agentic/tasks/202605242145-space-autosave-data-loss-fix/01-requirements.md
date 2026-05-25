# 需求分析：Space 自动保存覆盖 + Live 编辑器空白根因修复

## 文档信息

- Task ID: 202605242145-space-autosave-data-loss-fix
- 日期: 2026-05-24
- 等级: A 级（多文件改动 + 数据丢失防护，等同 P 级风险）

## 需求背景

同一个 bug 第 4 次出现：用户进入 Space 默认 Live 模式打开 `profile-card.md`，渲染区只显示 Plate placeholder `开始编写...`，**编辑器实际为空**。

前 3 轮修复全部围绕 `MarkdownEditor` 的 mount 时序展开（commits `dbd9d28` / `a1fec19` / `dfa805d`），全部失败。本轮停手收集症状层证据后发现：

- **服务端 `profile-card.md` content 字节数为 0**（API `/space/content` 返回 `size: 0`、`checksum: e3b0c44...` 即空字符串 SHA256）
- 同一 item 的修订历史显示：v8 = 11296 bytes（健康）→ v9 = 11299 bytes（健康，2026-05-23 12:17）→ **v10 = 0 bytes，change_summary "更新 Space 文件"**（前端 auto-save 硬编码，2026-05-24 16:33）
- 其他文件（big-50m.md、d2 样例）`version_no=1`，因为用户没有把它们当默认页面反复打开，**没被刷空**

也就是说，UI 空白只是表象，**真正的灾难是前端 auto-save 把空 draft 当作"已修改"写回服务器，把用户内容覆盖成 0 字节**。

## 目标

1. **止血**：阻止 `useSpaceFile` 的 auto-save 在 draft 还没从 `contentData` 完成 hydration 之前触发，避免把空 draft 覆盖回 server
2. **修 UI 根因**：让 Plate Live editor 在 content 后到 / revision 变化时能正确更新显示（codex 找到的 Plate v48 `usePlateEditor({value})` mount-once 问题）
3. **数据恢复**：用 v9 修订（11299 bytes）恢复 `profile-card.md` 内容
4. **清理**：删除 round 3 fix 留下的调试 `console.log`

## 非目标

- 不引入 React Query v5 `isFetching` / `dataUpdatedAt` 的全面重构（codex 提议的 hydration 状态机太重，本轮只解决最小止血面）
- 不改后端 `UpdateContent` 接口（后端拒绝空覆盖是 P 级修复，本轮单独跟进）
- 不改其他 editor（CSV / Diagram）的 dirty 判断 —— 它们没用 Plate，没有 mount-once 问题；但 hydration 守卫会顺带保护它们

## 输入输出

- 输入：当前前端代码 + server 上残留的 v9 修订
- 输出：
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts` — hydration 守卫
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx` — Plate remount key 用 revisionId + 删 debug 日志
  - 数据库：profile-card.md 新增一条 v11 = v9 内容的修订
  - 任务交付文档 5 份

## 影响范围

- 前端：仅 Space 模块的 hooks / MarkdownEditor
- 服务端：无代码变更
- 数据：恢复 1 个文件的 1 条修订

## 约束条件

- **不能扩大改动范围**：本轮只解决"auto-save 写空"+ "Live 显示空"两件事
- 修复必须确保用户已经在编辑器里输入但还没 1.5s save 的内容不会被错误地洗掉
- 修复必须确保切换文件时 draft 不会被上一个文件污染

## 风险点

- hydration 守卫如果做得太严，可能让正常的 dirty 判断失效（save 永远不触发）
- Plate remount key 加 revisionId 后：用户编辑期间如果有外部 refetch 触发 revision 变化，会强制 remount 导致**正在输入的内容被洗掉**（这是前 3 轮反复掉的坑）
- 数据恢复用 PUT API 必须带 `base_revision_id`，否则会因为 stale 写入被拒绝

## 验收标准

1. 浏览器进入 `profile-card.md` 默认 Live 模式，立刻显示完整 markdown 渲染内容（不再是 placeholder）
2. 1.5 秒之后**不再产生** `version_no = N+1` 的空覆盖修订
3. 用户在 Live 中正常编辑、1.5 秒后能正确 save
4. 用户切换文件时 Plate 正确 remount 显示新文件
5. console 中不再有 `[SpaceLive]` 调试日志
6. 在 SQL 中查 profile-card.md 最新 revision，`size_bytes >= 11299`
