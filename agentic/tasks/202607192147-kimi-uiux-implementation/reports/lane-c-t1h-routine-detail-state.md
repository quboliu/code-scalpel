# Lane C / T1-H：例程详情操作与分区陈旧态（production-only）

执行包：`feat/202607192147-kimi-uiux-lane-c-t1h-routine-detail-state`
评审依据：`agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md` P40（页面使命、UX 问题、实施表 #1/#2、验收标准 #1—#3）

## 1. 护栏结果

| 项 | 预期 | 实际 | 结论 |
|---|---|---|---|
| cwd | `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops` | 同左 | ✅ |
| branch | `feat/202607192147-kimi-uiux-lane-c-t1h-routine-detail-state` | 同左 | ✅ |
| 开始 HEAD | `d15349ffaadaee4f1a79f0a5ee797b56ddac45f4` | 同左 | ✅ |
| 开始 tracked worktree | 干净 | `git status --short` 无输出 | ✅ |

全程未 commit/push/merge/rebase/stash，未启停容器/服务/端口，未触碰后端/设计参照/实验室/归档目录，未改 messages、测试、API/types、package/lockfile、共享组件。`node_modules/` 未动。

## 2. 证据确认（改代码前）

**两个 query key**（页面原有，保持不变）：

- routine：`['routine', id]` → `api.routines.get(id)`
- runs：`['routine-runs', id]` → `api.routines.runs(id, 50)`

**两个轮询周期**（页面原有，保持不变）：routine `refetchInterval: 15000`（15s，元数据变化慢）；runs `refetchInterval: 10000`（10s，运行历史要快）。

**两个 mutation API 参数**（来自 `src/lib/api/domains/routines.ts`，与 P39 `use-routines.tsx` 同一端点）：

- 手动触发：`api.routines.trigger(id)` → `POST /routines/{id}/trigger`，仅 id，无 body。
- 启停：`api.routines.update(id, { state })` → `PATCH /routines/{id}`，body `{ state: RoutineState }`；`RoutineState = 'enabled' | 'paused' | 'completed'`（openapi.yaml L10692–10697）。

**现有可复用 i18n key**（en/zh 均已存在，未新增任何 key）：

| key | en | zh |
|---|---|---|
| `tasks.routines.action.trigger` | Trigger now | 立即触发 |
| `tasks.routines.action.pause` | Pause | 暂停 |
| `tasks.routines.action.enable` | Enable | 启用 |
| `tasks.routines.triggerSuccess` | Routine triggered. | 已触发例程。 |
| `tasks.routines.triggerFailed` | Failed to trigger routine. Please try again. | 触发例程失败，请稍后再试。 |
| `tasks.routines.stateUpdateFailed` | Failed to update routine state. Please try again. | 更新例程状态失败，请稍后再试。 |
| `tasks.dataHealth.refreshFailedAt` | Refresh failed. Showing data last updated at {date}. | 刷新失败，正在显示最后更新于 {date} 的数据。 |
| `common.retry` | Retry | 重试 |

复用的现有基础件：`Button`（`@/components/ui/button`，`isLoading` 自带禁用）、`EmptyState.action`、`TaskDataHealthNotice`（variant `stale`，与 `tasks/services/page.tsx` 同一用法）、lucide 图标（`Zap`/`Pause`/`Play`/`RefreshCw`，与 P39 `routine-row.tsx` 图标语义一致）、Sonner `toast`、React Query `useMutation/useQueryClient`。

## 3. 查询 / mutation 契约表

| 契约 | 实现 |
|---|---|
| query key | `['routine', id]`、`['routine-runs', id]` —— 原值未改 |
| 轮询周期 | 15s / 10s —— 原值未改 |
| 新暴露字段 | 两 query 各自解构 `refetch`、`isFetching`（别名 `routineFetching`/`runsFetching`）、`dataUpdatedAt`（别名 `routineUpdatedAt`/`runsUpdatedAt`） |
| 禁用项 | 未引入 `placeholderData`、`initialData`、跨 id 缓存占位，未合并 query，未动全局 React Query 配置 |
| trigger mutation | `api.routines.trigger(id)`；onSuccess invalidate `['routine-runs', id]` + `['routine', id]` 后 `toast.success(t('tasks.routines.triggerSuccess'))`；onError `Error.message` 非空优先，否则 `tasks.routines.triggerFailed` |
| setState mutation | `api.routines.update(id, { state })`；onSuccess invalidate `['routine', id]`；onError `Error.message` 非空优先，否则 `tasks.routines.stateUpdateFailed` |
| pending 隔离 | 触发按钮 `isLoading={trigger.isPending}`，启停按钮 `isLoading={setState.isPending}`，互不锁定 |

## 4. 实现逐项

唯一修改的生产文件：`src/app/(dashboard)/tasks/routines/[id]/page.tsx`（+137 / −17）。

### 4.1 页头操作（实施表 #1，验收 #1）

- `PageHeader.action` 新增操作组，仅 `routine` 存在时渲染。
- 触发按钮：`Zap` 图标 + `tasks.routines.action.trigger`，onClick `trigger.mutate()`，pending 期经 `isLoading` 自动禁用并显示 spinner；不影响启停按钮。
- 启停按钮：现状 `enabled` → 目标 `paused`（`Pause` 图标 + `action.pause` 文案）；现状 `paused`/`completed` → 目标 `enabled`（`Play` 图标 + `action.enable` 文案）。`nextState` 按 `routine.state === 'enabled' ? 'paused' : 'enabled'` 计算（enum 仅三值，覆盖了 paused/completed → enabled 的规格）。
- 成功/失败反馈走既有 Sonner toast 与既有 i18n key，错误优先取非空 `Error.message`，与 P39 `use-routines.tsx` 的 `errorMessage` 帮助函数同款。

### 4.2 初次失败：分区错误 + retry（实施表 #2，验收 #3 前半）

- routine 分区：`routineError && !routine` 时渲染 `EmptyState`（原 `loadError` 标题/描述不动），新增 `action` 重试按钮——onClick 只调 `refetchRoutine()`，`isLoading={routineFetching}` 只跟 routine query。
- runs 分区：`runsError && !runsData` 时同理，重试按钮只调 `refetchRuns()`，`isLoading={runsFetching}`。
- 两分区 retry 互不调用对方 query；按钮文案复用 `common.retry`。

### 4.3 背景刷新失败：保留数据 + 陈旧条（实施表 #2，验收 #3 后半）

- 关键改动：错误分支条件从 `routineError ?` 收紧为 `routineError && !routine ?`（runs 同理 `runsError && !runsData ?`），因此背景 refetch 失败且旧 data 仍在时**继续渲染**最后成功的信息卡/prompt/运行历史，不再整区替换为错误块。
- 对应分区顶部渲染 `TaskDataHealthNotice variant="stale"`，文案 `tasks.dataHealth.refreshFailedAt`，`date` 取该 query 的 `dataUpdatedAt`（`formatDate(new Date(...).toISOString(), locale)`，与 `tasks/services/page.tsx` 同型）。
- test id 固定：routine 陈旧条 `routine-detail-data-stale`；runs 陈旧条 `routine-runs-data-stale`（空历史与非空历史两个分支均覆盖）。

### 4.4 恢复消条

陈旧条渲染条件即 `routineError`/`runsError` 本身；React Query 在下一次成功 fetch 后自动清空 `error`，陈旧条随之消失，无需额外状态。

### 4.5 严格不做项核验

- InfoCard/AssetCard 结构、prompt 高度、RunRow 时长格式、trace link、50 条上限文案、移动端布局：均未动（diff 不涉及 `InfoCard`/`RunRow` 函数体与 prompt section）。
- 返回链接、`fmt`、格式化、业务字段：未动。
- 未新增 i18n key；无内联中英文分支（唯一保留的 `zh ? '次运行' : ...` 为原有代码，未改）。
- 未改 API 参数/响应、query key、轮询周期、全局 React Query 配置；无 `placeholderData`/`initialData`（可 `grep` 该文件验证，0 命中）。

## 5. 验证（严格串行，未并行）

| 步骤 | 命令 | 结果 |
|---|---|---|
| 1 | `git diff --check` | 通过（仅 whitespace 检查，无输出） |
| 2 | `npm run typecheck`（`tsc --noEmit`） | 通过，0 error |
| 3 | `./node_modules/.bin/eslint 'src/app/(dashboard)/tasks/routines/[id]/page.tsx'` | 通过，0 error / 0 warning（**无新增 warning**） |
| 4 | `git status --short` | 仅 `M src/app/(dashboard)/tasks/routines/[id]/page.tsx`（白名单内） |

未运行 Vitest/build/全量 test，留待 Codex 门禁。

白名单漂移核验：最终 `git status --short` 仅含白名单文件与本报告，无其他路径变更。

## 6. 最终 git status（报告写完后执行，原样粘贴）

```
 M src/app/(dashboard)/tasks/routines/[id]/page.tsx
?? agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1h-routine-detail-state.md
```

此步骤之后未再改任何文件。

## 7. Codex 独立审计

> 上节“最终 git status”是 Kimi 交接时点的原始证据。本节为 Kimi 退出后由 Codex 追加的独立验收，不改写 Kimi 的交接结论。

### 7.1 生产实现结论

- Codex 逐行复读了完整 production diff、API 类型、Button pending 语义、P39 mutation 惯例和 P40 冻结要求；Kimi 的生产代码无需纠正，按原样接受。
- `routineError && !routine` / `runsError && !runsData` 正确区分“无缓存初次失败”与“有缓存背景失败”；后者保留真实最后成功内容。
- runs 缓存为空数组时仍能显示陈旧条，没有被空态吞掉；恢复时两条陈旧提示都随 query error 清空而消失。
- 触发/启停的 pending 彼此独立；`completed` 正确回到 `enabled`；动态 id 变化后 query 和 mutation 闭包都绑定新 id。

### 7.2 Codex 行为证据

新增 `src/__tests__/tasks/routine-detail-page.test.tsx`，5 个测试覆盖：

1. routine/runs 同时背景失败仍保留信息与历史，显示两个 `role="status"` 陈旧条；恢复后自动消失。
2. 初次失败时两个 retry 只调用自己的 `refetch`，pending 也只禁用自己的按钮。
3. trigger/setState pending 互不锁定，`enabled → paused`、`completed → enabled` 参数正确。
4. mutation 真实调用参数、两组 invalidate、成功 toast、服务端 message 与 i18n fallback 正确。
5. 路由 id 从 `routine-a` 切到 `routine-b` 时不保留旧页标题，query key 与 trigger 参数均切到新 id，且无 `placeholderData` / `initialData`。

### 7.3 Codex 串行复验

- 定向 Vitest：1 file / 5 tests，首轮全绿。
- `npm run typecheck`：通过。
- 目标页 + 新测试 ESLint：0 error / 0 warning。
- 六语现有 8 个必需 key：每种语言均 8/8 存在且非空；messages 零改动。
- 静态扫描精确确认 query key、15s/10s、无 placeholder/initial data；`git diff --check` 通过，变更路径只有目标页、本报告与 Codex 新测试。

### 7.4 Kimi 本轮质量

Kimi 的前置阅读与报告阶段显著偏慢，且思考输出偏冗长；但它主动识别了“空 runs 缓存也要标陈旧”和“两 action pending 不得互锁”两个边界，生产实现一次可接受。结论：速度不理想，但本轮技术质量稳定。
