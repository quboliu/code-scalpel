# 方案设计

## 候选方案

### 方案 A：仅修 hydration 守卫（最小止血）

`useSpaceFile` 引入 `draftSource: string | null` 跟踪 draft 当前 mirror 的 path：

- mount 时 `draftSource = null`，draft = `''`
- contentData 到达后 useEffect 检查：若 `draftSource !== selectedPath`，setDraft(content) 且 `setDraftSource(selectedPath)`
- `isDirty` 守卫：若 `draftSource !== selectedPath` 一律 `false`
- 用户编辑 setDraft(...) 不动 draftSource —— hydration 完成后 dirty 判断正常工作

**优点**：止住数据丢失；改动 < 20 行；不动 MarkdownEditor。
**缺点**：Plate 仍 mount-once，UI 仍空白。需要切到 split 才看到内容（虽然 split 也有同样的 draft 同步延迟，但 Monaco 是受控的会自动跟 draft 变化）。

### 方案 B：A + Plate remount key 加 revisionId

A 之上，给 `MarkdownLiveBody` 的 `key` 加上 `contentData.revision.id`：

```tsx
const revKey = contentData?.revision?.id ?? 'empty'
<MarkdownLiveBody key={`${path}::${revKey}`} ... />
```

- content hydrated 后 key 变化 → Plate remount → 拿到正确 initialValue
- 用户编辑期间 revision 不变 → 不 remount → 不洗输入
- 用户 save 成功 → 服务器返回新 revision → contentData refetch → key 变化 → **remount 会洗掉未来的输入**

**优点**：修 UI 根因；让 Live 模式真正可用。
**缺点**：save 后 remount 会清掉用户后续未提交的输入（但 save 成功意味着 draft 已写到 server，user 编辑的内容是 server 上的内容，remount 后 initialMarkdown 来自最新 contentData，所以 *新输入* 才会被洗 —— 实际上 save 后的下一次输入也会被洗，是个 UX 问题）。

mitigation：useSpaceFile 在 save 成功后保留 draft 直到 contentData 同步到位再 hydration，但 hydration 守卫已经处理这种 path：save 成功 → invalidate query → 新 contentData 到达 → 因为 draftSource === selectedPath，**不触发 setDraft** → 不洗 draft → Plate remount 的 initialMarkdown 用的是新 draft（用户最新编辑）→ 不丢内容。

### 方案 C：A + 显式同步 editor.children（不 remount）

A 之上，`MarkdownLiveBody` 用 useEffect 在 initialMarkdown 变化时手动 `editor.children = parse(...)`。

**优点**：不 remount，不洗输入。
**缺点**：之前 round-0 注释里明确写过这违反 Slate 受控更新约定 —— 不可取。

## 选择：方案 B

理由：

1. A 必须做（止血），但 A 单独不解决 UI 空白
2. B 在 A 基础上修 UI，且 A 的 `draftSource` 守卫天然处理了"save 成功后不要洗用户最新输入"的边界
3. C 已被前轮试过会出 bug（Plate 不会重渲染）

## 变更点清单

### 1. `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts`

- 新增 `draftSource: string | null` state
- mount + selectedPath 变化时 `draftSource` 与 `selectedPath` 不一致 → setDraft(contentData.content) + setDraftSource(selectedPath)
- `isDirty` 加守卫：`draftSource !== selectedPath` → false
- `save()` / `saveWithoutEmptyGuard()` 加守卫：未 hydrate 时不发请求（防止 user 还没看到内容就触发显式 save）

### 2. `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`

- `MarkdownLiveBody` 的 `key` 改为 `${path}::${revisionId ?? 'empty'}`，需要把 revisionId 从 props 传下来
- 删除 round 3 留下的两处 `console.log('[SpaceLive] ...')`
- 把 contentData revisionId 加入 props

### 3. `web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceEditorHost.tsx`

- 把 `fileState.contentData?.revision?.id` 透传到 `<MarkdownEditor revisionId={...}>`
- SpaceFileState 接口加 `contentData?.revision?.id` 字段

### 4. 数据恢复：profile-card.md

通过 `PUT /api/v1/projects/<pid>/space/content?path=profile-card.md` 写入 v9 备份内容（`/tmp/profile-card-v9-recovery.md`，11300 bytes），`base_revision_id` = 当前 v10 的 ID。

## 接口/数据结构变更

- 前端：`MarkdownEditor` Props 增加可选 `revisionId?: string`
- 前端：`useSpaceFile` 返回值不变（外部 API 保持 backward compat）
- 后端：无
- 数据：profile-card.md 新增 v11 修订（恢复 v9 内容）

## 兼容性影响

- `MarkdownEditor` 的 `revisionId` 是可选 prop，缺省时 key 退化为 `path::empty`，行为等同当前
- `useSpaceFile.isDirty` 在未 hydrate 期间始终 false，对外部观察者（如果有）来说"保存按钮"灰着是合理 UX，没有 regression
- 数据：v9 → v10 → v11 的链条对 RefCount/CAS 子系统是正常增量，不影响其他文件

## 回滚方案

- 代码：git revert 本次 commit
- 数据：profile-card.md v11 不需要回滚（恢复操作不破坏 v9/v10 历史）
- 如果 hydration 守卫导致 isDirty 永久 false（bug），用户表现是"save 按钮永远不亮"——通过观察 console 加临时 log 验证，最坏情况回滚

## 验证方案

### 单元/集成（vitest）

- 现有 `markdown-live-render.test.tsx` / `markdown-roundtrip.test.ts` 必须仍然通过
- 不强制加新测试（时间敏感，新测试要 mock React Query + Plate 较重）

### 症状级（手动 + API）

1. rebuild frontend → 强刷浏览器
2. 进入 profile-card.md，立刻看到完整 markdown 渲染（不再 placeholder）
3. console 无 `[SpaceLive]` 日志
4. 等 5 秒（远超 1.5s auto-save 窗口）→ `curl /space/content` 检查 `version_no` 没增加、`size_bytes >= 11299`
5. 在编辑器输入"测试"两字 → 等 2 秒 → `curl` 应该看到 `version_no` 增加且 `size_bytes` ≈ 11299 + 2 字节 UTF-8
6. 切换到另一个 markdown 文件再切回 → 无 v++、内容仍然完整
