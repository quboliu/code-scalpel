# Kimi K3 机械执行包：Lane C / T1-G 例程危险操作与行级反馈

你是受 Codex 监督的 Kimi Code K3。本次只实施 P39/T1 的生产代码：删除确认改用共享 `ConfirmDialog`，四个 mutation 补齐反馈，pending 精确到对应例程行。翻译与测试由 Codex 后续负责。契约已冻结，不是讨论题；护栏通过并完成精确读取后立即编辑，禁止扩大调研。

## 1. 固定工作区与护栏

- 工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 必须处于分支：`feat/202607192147-kimi-uiux-lane-c-t1g-routine-actions`
- 起始 HEAD 必须是：`cfe3de032857099d8b617c41a2d7dd1431cb1836`
- 开始时只运行并核对：`pwd`、`git branch --show-current`、`git rev-parse HEAD`、`git status --short`。
- 唯一允许的未跟踪项是 Codex 预置的 `node_modules` symlink；不得修改、删除或 stage。若其他条件不符，立即停止且不得写文件。

## 2. 精确读取范围

只读：

- `src/app/(dashboard)/tasks/routines/page.tsx`
- `src/app/(dashboard)/tasks/routines/_components/routine-row.tsx`
- `src/app/(dashboard)/tasks/routines/_components/use-routines.tsx`
- `src/components/hf/ConfirmDialog.tsx`（只确认既有 props）

不得读取 messages、测试、其他页面、依赖源码或冻结评审全文。已冻结事实：`api.routines.trigger(id)` 返回 `RoutineRun`，`fork(id)` 返回含 `id/name` 的 `Routine`；当前 Sonner 支持 `toast.success(message, { action: { label, onClick } })`；TanStack mutation 的 `variables` 与 mutationFn 参数同形。

## 3. 唯一可写边界

只允许修改或创建：

1. `src/app/(dashboard)/tasks/routines/page.tsx`
2. `src/app/(dashboard)/tasks/routines/_components/routine-row.tsx`
3. `src/app/(dashboard)/tasks/routines/_components/use-routines.tsx`
4. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1g-routine-actions.md`

禁止修改 messages、测试、API/types、其他组件、package/lockfile、commands、Git 配置或其他源码；禁止 commit/push/rebase/merge；禁止服务、Docker、端口、浏览器、外部请求或 subagent。

## 4. 已定案的生产契约

### 4.1 `use-routines.tsx` mutation 反馈

- 引入 `useRouter`，在 hook 内取得 `router`。
- 保持 query key、15s 列表轮询、recentRuns 口径、过滤和数据合流不动。
- 可增加一个局部错误文案 helper：有非空 `Error.message` 时显示该 message，否则显示指定 i18n fallback。
- `setState`：保留成功 invalidate `['routines']`；新增 `onError` toast，fallback key `tasks.routines.stateUpdateFailed`。
- `trigger`：成功时 `await qc.invalidateQueries({ queryKey: ['routine-recent-runs'] })`，随后 success toast key `tasks.routines.triggerSuccess`；失败 error toast fallback key `tasks.routines.triggerFailed`。
- `remove`：保留成功 invalidate `['routines']`；新增 error toast fallback key `tasks.routines.deleteFailed`。
- `fork`：保留现有 invalidate、成功/失败 toast；成功 toast 增加 Sonner action：label key `tasks.routines.forkView`，点击 `router.push(`/tasks/routines/${forked.id}`)`。
- 不增加 setState/remove 的成功 toast，不改变 API 参数或响应契约。

### 4.2 `routine-row.tsx` 行级 pending

- props 增加必填 `triggerPending: boolean`。
- trigger 的 `IconButton` 增加 `disabled={triggerPending}`。
- 既有 fork/state/delete pending 与按钮行为保持；不得做移动菜单、aria label 带名称等后续 T9 项。

### 4.3 `page.tsx` 精确 pending 与共享确认

- 引入 `useState`、`type Routine` 与共享 `ConfirmDialog`。
- 建立 `deleteRoutine: Routine | null` 状态。
- 对每个 `RoutineRow` 精确传 pending：
  - `forkPending={fork.isPending && fork.variables?.id === routine.id}`
  - `triggerPending={trigger.isPending && trigger.variables === routine.id}`
  - `statePending={setState.isPending && setState.variables?.id === routine.id}`
  - `deletePending={remove.isPending && remove.variables === routine.id}`
- 删除按钮只执行 `setDeleteRoutine(routine)`；彻底移除 `window.confirm`。
- 页面根末尾只渲染一个 `ConfirmDialog`：
  - `open={deleteRoutine !== null}`
  - title key `tasks.routines.deleteDialogTitle`
  - description 沿用 `tasks.routines.deleteConfirm` 并传 name；无选中例程时为 undefined
  - confirmLabel `tasks.routines.action.delete`；cancelLabel `common.cancel`；`danger`
  - pending 仅当 `remove.isPending && remove.variables === deleteRoutine?.id`
  - confirm 时若有选中例程，调用 `remove.mutate(deleteRoutine.id, { onSuccess: () => setDeleteRoutine(null) })`
  - cancel 时清空选中例程；pending 期间关闭保护由共享组件负责
- 删除失败时 hook toast 报错且 dialog 保持打开，可再次确认；成功后 dialog 关闭。

## 5. 明确禁止的顺手改动

- 不做移动端 DropdownMenu、StatusStrip、recentRuns 错误条、CreateForm alert 等后续 P39 项。
- 不改 `/tasks/routines/[id]`，不新增详情页操作。
- 不改 15s/10s/3s 轮询，不改 query key/API，不新增 fallback、timeout 或 workaround。
- 不新增内联 `zh ?`；现有分支原样保留。

## 6. 执行与停止边界

1. 护栏通过后只读四个允许文件。
2. 第一轮写工具调用完成三文件生产改动；不要先输出长计划。
3. **串行**运行：`git diff --check` → `npm run typecheck` → 只针对三个生产 TSX 文件的 ESLint。禁止并行 typecheck/ESLint。
4. 写简短报告：逐文件改动、四 mutation 矩阵、行级 pending、确认 dialog、验证与白名单。
5. **报告写完后**再运行一次 `git status --short`，在报告中记录包含报告自身与 symlink 的真实最终状态；随后只核白名单并停止。

完成标准：删除不再走原生 confirm；取消零请求、失败可重试、成功关闭；四 mutation 反馈按契约闭环；操作只锁对应行；零轮询/API 漂移、零越界写入。终端只报告结果，不提出新方案。
