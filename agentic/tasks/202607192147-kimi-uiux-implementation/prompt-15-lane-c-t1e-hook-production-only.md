# Kimi K3 机械执行包：Lane C / T1-E Unified Tasks 来源健康契约

你是受 Codex 监督的 Kimi Code K3。本次只实施 T1-E 的共享 hook 生产代码；页面、i18n 与测试由 Codex 后续负责。该契约已完成设计裁决，不是讨论题。护栏通过并读取唯一生产文件后，必须立即编辑，禁止复述方案或扩大调研。

## 1. 固定工作区与护栏

- 工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 必须处于分支：`feat/202607192147-kimi-uiux-lane-c-t1e-unified-tasks`
- 起始 HEAD 必须是：`9298f1b019135c42cc42ae2950601f91e4fc81c9`
- 开始时只运行并核对：`pwd`、`git branch --show-current`、`git rev-parse HEAD`、`git status --short`。
- 唯一允许的未跟踪项是 Codex 预置的 `node_modules` symlink；不得修改、删除或 stage。若其他条件不符，立即停止且不得写文件。

## 2. 精确读取范围

只读：

- `src/lib/tasks/useUnifiedTasks.ts`
- `src/lib/tasks/types.ts`

不得读取页面、messages、测试 fixture、其他 hook 或依赖源码。React Query 运行时事实已由 Codex 实测冻结：背景 refetch 失败时，结果同时满足 `error != null`、`data !== undefined`、`isRefetchError === true`，旧 data 保留。

## 3. 唯一可写边界

只允许修改或创建：

1. `src/lib/tasks/useUnifiedTasks.ts`
2. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1e-unified-tasks-hook.md`

禁止修改页面、messages、测试、types.ts、package/lockfile、commands.md、其他源码与 Git 配置；禁止 commit/push/rebase/merge；禁止服务、Docker、端口、浏览器、外部请求或 subagent。

## 4. 已定案的生产契约

### 4.1 稳定来源身份

在 hook 文件导出：

```ts
export const UNIFIED_TASK_SOURCES = [
  'overview',
  'agent',
  'profileCards',
  'activeSessions',
  'routineRuns',
] as const

export type UnifiedTaskSource = (typeof UNIFIED_TASK_SOURCES)[number]
export type UnifiedTaskErrorsBySource = Partial<Record<UnifiedTaskSource, unknown>>
```

数组顺序必须与现有 `useQueries` 五个 query 的顺序一一对应；不得改 queryKey、queryFn、limit 或轮询。尤其保持 snapshot 15s、active sessions 3s 的预算不变。

### 4.2 `UnifiedTasksResult` 新字段

新增：

- `errorsBySource: UnifiedTaskErrorsBySource`
- `unavailableSources: UnifiedTaskSource[]`
- `staleSources: UnifiedTaskSource[]`
- `refetch: () => Promise<void>`（替换现有 `() => void`）

现有字段及 `stopTask` 契约不动。

### 4.3 唯一状态判定

按 canonical 来源顺序遍历五个 query result：

- `result.error == null`：不进入任何错误集合。
- `result.error != null`：写入 `errorsBySource[source]`。
- 同时 `result.data === undefined`：该 source 进入 `unavailableSources`。
- 同时 `result.data !== undefined`：该 source 进入 `staleSources`，代表背景失败但旧数据仍可展示。

禁止把“尚在首次 loading 且没有 error”误标 unavailable；禁止因单源失败清空其他来源 data。现有 backward-compatible `error` 仍保持“任一来源有 data 时为 null，全部无 data 才返回首个 error”的行为。

### 4.4 可等待的刷新

把 `refetch` 改为 `async`，用 `Promise.all` 等待五个 `result.refetch()` 全部完成后再 resolve；不得 fire-and-forget，不得吞掉、跳过或串行化任何来源。

## 5. 不得改变

- 五源 task 归一化、排序、counts、running、stopTask。
- query 数量、key、API、limit、15s/3s 轮询预算。
- `isLoading`、`isFetching`、`generatedAt` 与 backward-compatible `error` 语义。
- 不新增 API、fallback、timeout 或 workaround。

## 6. 执行与停止边界

1. 护栏通过后只读两个允许文件。
2. 第一轮写工具调用立即完成 hook 代码；不要先输出计划。
3. 运行 `git diff --check`、`npm run typecheck`、只针对 hook 文件的 ESLint。
4. 写简短报告：实际契约、React Query 判定、验证结果、最终 `git status --short`、白名单核对。
5. 再核 diff 只在两条白名单路径，随后停止。

完成标准：五源身份稳定；初次不可用与背景陈旧可机械区分；旧 data 保留；`refetch()` 真正可等待；零轮询漂移、零越界写入。终端只报告结果，不提出新方案。
