# Lane C / T1-E — useUnifiedTasks 来源健康契约实施报告

日期：2026-07-20
分支：`feat/202607192147-kimi-uiux-lane-c-t1e-unified-tasks`
起始 HEAD：`9298f1b019135c42cc42ae2950601f91e4fc81c9`
唯一改动文件：`src/lib/tasks/useUnifiedTasks.ts`（+39 / -3）

## 1. 实际落地的契约

### 1.1 稳定来源身份（hook 文件导出）

```ts
export const UNIFIED_TASK_SOURCES = [
  'overview', 'agent', 'profileCards', 'activeSessions', 'routineRuns',
] as const
export type UnifiedTaskSource = (typeof UNIFIED_TASK_SOURCES)[number]
export type UnifiedTaskErrorsBySource = Partial<Record<UnifiedTaskSource, unknown>>
```

数组顺序与 `useQueries` 五个 query 的顺序严格一一对应（overview → observability-overview、agent → observability-agent、profileCards → observability-profile-cards、activeSessions → active-sessions、routineRuns → routine-recent-runs）。queryKey、queryFn、limit、15s/3s 轮询预算均未改动。

### 1.2 `UnifiedTasksResult` 新字段

- `errorsBySource: UnifiedTaskErrorsBySource`
- `unavailableSources: UnifiedTaskSource[]`
- `staleSources: UnifiedTaskSource[]`
- `refetch: () => Promise<void>`（替换原 `() => void`）

原有字段（tasks、running、counts、isLoading、isFetching、error、generatedAt、stopTask）签名与语义不变。

### 1.3 状态判定（唯一判定路径）

按 canonical 顺序遍历五个 query result：

- `result.error == null` → 不进入任何错误集合（首次 loading 且无 error 不会被误标）。
- `result.error != null` → 写入 `errorsBySource[source]`。
  - 同时 `data === undefined` → 进入 `unavailableSources`（初次加载失败）。
  - 同时 `data !== undefined` → 进入 `staleSources`（背景刷新失败，旧 data 保留可展示）。

单源失败不清空其他来源 data；归一化、排序、counts、running、stopTask 逻辑未动。backward-compatible `error` 仍保持「任一来源有 data 时为 null，全部无 data 时返回首个 error」。

### 1.4 可等待的 refetch

```ts
const refetch = useCallback(async () => {
    await Promise.all(results.map((r) => r.refetch()))
}, [results])
```

`Promise.all` 等待五个 `refetch()` 全部完成后 resolve；无 fire-and-forget，无串行化，无跳过。

## 2. React Query 判定依据

采用 Codex 冻结的运行时事实：背景 refetch 失败时结果同时满足 `error != null`、`data !== undefined`、`isRefetchError === true`，旧 data 保留。因此仅以 `error != null` + `data === undefined` 区分初次不可用与背景陈旧，无需读 `isRefetchError`，逻辑对两种失败形态机械互斥。

## 3. 验证结果

- `git diff --check`：通过（无空白错误）。
- `npm run typecheck`（`tsc --noEmit`）：通过，零错误。
- `npx eslint src/lib/tasks/useUnifiedTasks.ts`：0 errors，1 warning（`react-hooks/exhaustive-deps`，tasks useMemo 缺 `overview` 依赖）。已对 HEAD 版本同文件做 stdin 对照验证：同一 warning 在改动前就存在（HEAD 第 235 行），非本次引入，未改动该依赖数组以遵守最小改动约束。

## 4. 报告完成后的最终 `git status --short`

```text
 M src/lib/tasks/useUnifiedTasks.ts
?? agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1e-unified-tasks-hook.md
?? node_modules
```

这是报告写入完成后的真实状态；报告为新增，symlink 未触碰。

## 5. 白名单核对

- 修改：`src/lib/tasks/useUnifiedTasks.ts` ✅（白名单第 1 条）
- 新建：`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1e-unified-tasks-hook.md` ✅（白名单第 2 条）
- `node_modules` 为 Codex 预置 symlink，未跟踪、未修改、未 stage。
- 无页面 / messages / 测试 / types.ts / lockfile 改动；无 commit / push；无新增 API、fallback、timeout 或 workaround。

## 6. Codex 独立审计与集成扩展

Codex 已逐行复核 Kimi 的生产代码，并以 TanStack Query Core 运行时探针确认：背景刷新失败时会同时保留 `data`、暴露 `error`，并进入 refetch error 状态。因此本实现以“有 error 且无 data”为 unavailable、“有 error 且保留 data”为 stale 的判定有运行产物支撑。Kimi 的生产代码无需纠正。

在该契约之上，Codex 另行完成本微批的页面消费层：

- 新增共享 `UnifiedTaskSourceHealth`，供 `/tasks` 与后续 `/tasks/all` 复用；不可用来源使用 alert 语义，陈旧来源使用 status 语义。
- `/tasks` 在页面标题后显示两条紧凑来源健康提示；健康时不渲染占位，不遮断现有任务内容。
- 六种语言均补齐五个来源名称与两类健康提示，没有引入页面内硬编码翻译分支。
- 新增 hook 契约测试与页面消费测试，共 2 个测试文件、6 个测试；覆盖初次失败、背景失败保留旧任务、首次 loading、轮询预算、五源 refetch 等待，以及健康/异常页面呈现。

独立验证结果：定向 Vitest 2 files / 6 tests 通过；TypeScript typecheck 通过；定向 ESLint 0 errors，仅保留经 HEAD 对照确认的 1 个既有 warning；六语言目标 key 集合与非空值审计通过；`git diff --check` 通过。完整仓库门禁将在提交推送阶段执行并记录。
