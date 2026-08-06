# Lane C / T1-G 例程危险操作与行级反馈 — 实施报告

分支：`feat/202607192147-kimi-uiux-lane-c-t1g-routine-actions` @ `cfe3de03`（护栏：pwd / branch / HEAD / status 全部符合，`?? node_modules` 为唯一未跟踪项，未触碰）。

## 逐文件改动

### 1. `use-routines.tsx`
- 新增 `import { useRouter } from 'next/navigation'`，hook 内取得 `router`。
- 新增局部 helper `errorMessage(err, fallbackKey)`：非空 `Error.message` 优先，否则 `t(fallbackKey)`。
- query key（`['routines']` / `['routine-recent-runs']`）、15s 轮询、recentRuns(50) 口径、过滤与数据合流均未动。

### 2. `routine-row.tsx`
- props 新增必填 `triggerPending: boolean`。
- trigger 的 `IconButton` 增加 `disabled={triggerPending}`；fork/state/delete 行为原样。

### 3. `page.tsx`
- 新增 `useState`、`type Routine`、`ConfirmDialog` 导入。
- 新增 `deleteRoutine: Routine | null` 状态。
- 行级精确 pending（见下）；删除按钮仅 `setDeleteRoutine(routine)`，`window.confirm` 已彻底移除。
- 根末尾渲染唯一一个共享 `ConfirmDialog`。

## 四 mutation 反馈矩阵

| mutation | onSuccess | onError |
|---|---|---|
| setState | 保留 invalidate `['routines']`（无成功 toast） | toast fallback `tasks.routines.stateUpdateFailed` |
| trigger | `await invalidateQueries(['routine-recent-runs'])` → success toast `tasks.routines.triggerSuccess` | toast fallback `tasks.routines.triggerFailed` |
| remove | 保留 invalidate `['routines']`（无成功 toast） | toast fallback `tasks.routines.deleteFailed` |
| fork | 保留 invalidate + success toast，新增 Sonner action：label `tasks.routines.forkView` → `router.push(/tasks/routines/${forked.id})` | toast fallback `tasks.routines.forkFailed`（保留） |

错误文案统一走 `errorMessage`：有非空 `Error.message` 显示 message，否则 i18n fallback。API 参数与响应契约未变。

## 行级 pending

- `forkPending={fork.isPending && fork.variables?.id === routine.id}`
- `triggerPending={trigger.isPending && trigger.variables === routine.id}`
- `statePending={setState.isPending && setState.variables?.id === routine.id}`
- `deletePending={remove.isPending && remove.variables === routine.id}`

仅锁定发起操作的对应行，其他行按钮不受影响。

## 删除确认（共享 ConfirmDialog）

- `open={deleteRoutine !== null}`；title `tasks.routines.deleteDialogTitle`。
- description 沿用 `tasks.routines.deleteConfirm` 并传 `{ name }`；无选中例程时为 `undefined`。
- `confirmLabel=tasks.routines.action.delete`，`cancelLabel=common.cancel`，`danger`。
- `pending={remove.isPending && remove.variables === deleteRoutine?.id}`；pending 期间关闭保护由共享组件负责。
- confirm：有选中例程时 `remove.mutate(deleteRoutine.id, { onSuccess: () => setDeleteRoutine(null) })`。
- cancel：`setDeleteRoutine(null)`（零请求）。
- 失败：hook error toast，dialog 保持打开可重试；成功：onSuccess 关闭。

## 验证

- `git diff --check`：通过。
- `npm run typecheck`（`tsc --noEmit`）：通过。
- ESLint（仅三个生产 TSX 文件）：0 error，4 warning —— 均为改动前既有的 `routines` 逻辑表达式 useMemo 依赖警告（`react-hooks/exhaustive-deps`），非本次引入。

## 白名单核对

仅改动 3 个允许的生产文件并新增本报告；未触碰 messages、测试、API/types、其他组件、package/lockfile、Git 配置；无 commit/push。最终 `git status --short`（报告写入后实测）：

```
 M src/app/(dashboard)/tasks/routines/_components/routine-row.tsx
 M src/app/(dashboard)/tasks/routines/_components/use-routines.tsx
 M src/app/(dashboard)/tasks/routines/page.tsx
?? agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1g-routine-actions.md
?? node_modules
```

3 个修改文件 + 本报告均在白名单内；`node_modules` symlink 为 Codex 预置，未修改、未删除、未 stage。

## Codex 独立审计

### 生产实现结论

- Codex 逐行复读三个生产文件及完整 diff；Kimi 的生产实现无需纠正，按原样接受。
- 四种 mutation 的 variables 形状与行级 pending 判断一致；trigger 精确 invalidate `['routine-recent-runs']`；fork action 精确跳转新副本 id。
- 删除路径已彻底移除 `window.confirm`；取消零请求，失败保留对话框，成功才关闭。
- 查询 key、15s 轮询、`recentRuns(50)` 与 API/types 契约均未改动。

### Codex 补齐项

- 六语各新增 6 个非空 key：`deleteDialogTitle`、`deleteFailed`、`forkView`、`stateUpdateFailed`、`triggerFailed`、`triggerSuccess`。深比较证实旧 leaf 零改动。
- 新增页面行为测试：四种 mutation 只禁用 variables 命中的那一行；删除必须经共享 `ConfirmDialog`，取消不发请求，成功回调后才关闭。
- 新增 hook 行为测试：trigger 成功后刷新运行格并 toast；fork toast 带可执行的详情 action；四种 mutation 失败都有服务端 message 或 i18n fallback。

### Codex 串行复验

- 定向 Vitest：2 files / 5 tests 全绿。首轮唯一失败为测试在全页查询同名 `Delete` 按钮；收窄到 dialog 作用域后通过，生产代码未因此修改。
- `npm run typecheck`：通过。
- 定向 ESLint：0 error；仅 `use-routines.tsx` 中 4 条既有 `react-hooks/exhaustive-deps` warning，本轮未引入。
- 六语 HEAD 前后深对账、`window.confirm` 扫描与 `git diff --check`：全部通过。

### Kimi 本轮质量

Kimi 遵守 production-only 边界与串行验证顺序，生产 diff 可直接接受；主要不足仍是速度，尤其报告阶段偏慢。本轮没有生产修正轮，有效交付质量评为稳定。
