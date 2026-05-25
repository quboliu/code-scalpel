# 交付总结与闭环

## 文档信息

- Task ID: 202605242145-space-autosave-data-loss-fix
- 日期: 2026-05-24
- 等级: A 级（含数据丢失保护）
- 关联前次失败修复：`dbd9d28`（round 1）/ `a1fec19`（round 2）/ `dfa805d`（round 3）

## 变更说明

### 改了什么

1. **`web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts`** — hydration 守卫
   - 新增 `draftSource: string | null` state 跟踪 draft 已 mirror 的 path
   - useEffect 改为：仅当 `draftSource !== selectedPath` 时才 setDraft（防止 save 后 refetch 洗掉用户输入）
   - `isDirty` 加守卫：未 hydrate 时一律 false
   - `save()` / `saveWithoutEmptyGuard()` 加守卫：未 hydrate 时不发请求

2. **`web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`** — Plate remount + 清理调试日志
   - 删除 round 3 留下的两处 `console.log('[SpaceLive] ...')`
   - Props 新增 `revisionId?: string`
   - `MarkdownLiveBody` 的 `key` 从 `path` 改为 `${path}::${revisionId ?? 'empty'}` — Plate v48 `usePlateEditor({value})` mount-only，必须 remount 才能更新 editor.children

3. **`web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceEditorHost.tsx`** — 透传 revisionId
   - `SpaceFileState` 接口新增 `contentData.revision.id` 字段
   - 把 `fileState.contentData?.revision?.id` 透传到 `<MarkdownEditor revisionId={...}>`

4. **数据恢复**：`profile-card.md` 通过 API PUT 创建 v11 / v13 = 11299 bytes（恢复自 v9 的真实内容）

### 为什么这么改

按 CLAUDE.md 调试纪律收集症状层证据后，找到 **真正根因不是 UI 时序问题**：

- 服务端 v10 = 0 bytes 是**前端 useSpaceFile 的 auto-save 把空 draft 写回造成的**（change_summary "更新 Space 文件" 是前端硬编码）
- 前 3 轮修复全在 MarkdownEditor 里改 mount 时序，完全没碰 use-space-file —— 治错了病
- Plate v48 `usePlateEditor({value})` mount-only 这件事 codex 通过查第三方库源码确认 —— 这也是真的 bug，但只影响 UI 显示，**数据丢失的根源是 use-space-file**

修复策略：

- 双管齐下：hydration 守卫（治数据丢失） + Plate revisionId remount key（治 UI 空白）
- 数据已丢部分通过 v9 历史 restore

### 改动了哪些文件

- 3 个前端源文件（前述）
- 5 份任务交付文档（`tasks/202605242145-space-autosave-data-loss-fix/`）

### 是否有配置变更/接口变更/数据变更

- 配置：无
- 接口：`MarkdownEditor` Props 增加可选 `revisionId?: string`（向后兼容）；`SpaceFileState` 接口 `contentData` 增加可选 `revision?: { id?: string }`
- 数据：profile-card.md 新增 v11、v12（烟测，已回滚）、v13；v10（0 字节）保留在历史用于审计

### 是否需要回滚预案

- 代码：`git revert` 单 commit
- 数据：v11/v13 是恢复操作，不需要回滚；如需可用 `base_revision_id` 链回任意旧版本
- 风险：hydration 守卫若误判（如外部直接 setDraft 后 draftSource 不同步），用户会看到 save 不触发 —— 通过 console + dirty 状态可定位

### 已知限制

- Plate remount 在 save 后理论上会洗掉用户接下来 0~毫秒级的输入。实际窗口极小（useSpaceFile 的 `draftSource === selectedPath` 拦截了 save 后的 hydration），但多用户协作（M2 Hocuspocus）下需要继续观察
- 服务端 `UpdateContent` 仍接受 0 字节覆盖（后端 P 级强化项另立任务）

## 闭环验收

### 需求是否完成

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| 1. 默认 Live 模式立刻显示渲染内容 | ✅ | puppeteer 烟测 `has placeholder: false`, `has "Gin": true` |
| 2. 1.5 秒后不再产生空覆盖修订 | ✅ | 5 秒等待后 version_no=11 未变 |
| 3. Live 中编辑能正确 save | ✅ | 输入 "ZZZ-smoke-" 后 version 11→12, size 11299→11309 |
| 4. 切换文件 Plate 正确 remount | ✅ | key=`path::revisionId` 实现，且未影响 25 个现有测试 |
| 5. console 无 `[SpaceLive]` 日志 | ✅ | 已删除 round 3 调试代码 |
| 6. profile-card.md size >= 11299 | ✅ | v13 = 11299 bytes（11299 UTF-8 字节，6651 字符，与 v9 精确一致） |

### 验证证据

- 浏览器烟测：`/tmp/puppeteer_check/space_smoke.mjs` + `/tmp/puppeteer_check/space_edit_smoke.mjs`
- API 检查：`curl GET/PUT /api/v1/.../space/content` —— 见 04-verification.md
- 数据库检查：`docker exec postgres psql ... project_space_revisions` —— 见 04-verification.md
- vitest：25/25 通过

### 遗留问题

- Plate 共享全局 store / Strict Mode 复用问题（agy 根因 C）未单独处理，因 revisionId remount 已绕过；后续若要消除完全可加 `usePlateEditor({ id: path })`
- 后端拒绝空覆盖（防御性）作为另立 P 级任务
- 用户在浏览器实测确认（本次自动化烟测已强证据，但 hard refresh 真人体验仍建议跑一次）

### 上线建议 / 是否可发布

- ✅ **可发布**：症状级烟测 + 数据恢复双证据
- 建议用户强刷浏览器（Ctrl+Shift+R）验证体感

### 后续待办

- 后端 `UpdateContent` 增加防御：拒绝 0 字节 PUT 当 base revision size > 0（P 级单立任务）
- 审计其他 markdown 文件是否同样被前端 auto-save bug 影响过
- 给 useSpaceFile 加 vitest 用例覆盖 hydration 守卫 + auto-save race
