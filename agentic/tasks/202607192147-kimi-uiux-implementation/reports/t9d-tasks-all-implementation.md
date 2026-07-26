# T9-D / P38 `/tasks/all` — K3 自主实施报告（#2/#3/#5，仅桌面）

日期：2026-07-26
分支：`feat/202607192147-kimi-uiux-lane-d-t9d-tasks-all-r2`
起始 HEAD：`45e67bf4fbbd3bd5fd437a8e960b54d904621b03`
实施人：Kimi Code K3（无子 agent）；验收：Codex 独立进行
范围：P38 实施表 #2（>100 行 react-virtuoso 虚拟化）、#3（stopTask 可观测 async mutation + 行内两段确认 + 失败重试）、#5（合流来源口径说明）。#1/#4（T4-E）、#6（T1-F）已在前序批次完成，本轮不重做、不回退。

## 1. 条目逐条映射

### P38 #2 — 列表 >100 行启用 react-virtuoso

- 落点：`src/app/(dashboard)/tasks/all/page.tsx`
  - `VIRTUALIZATION_THRESHOLD = 100`（page.tsx:37，注释注明与 T6-B / P29 #7 阈值定案一致）。
  - `filtered.length <= 100` 保持普通 `map`（`space-y-3` 容器 + `Fragment` 承载 key）；`> 100` 切换 `<Virtuoso useWindowScroll data={filtered} computeItemKey={…} itemContent={…}>`（page.tsx:381—393），行间距由 item 内 `pb-3` 承担，与 map 分支视觉一致。
  - 两分支共用同一 `renderTaskRow`（page.tsx:214—224），行内容与停止接线机械一致；虚拟化判定基于**过滤后**的 `filtered`，非全量 `tasks`。
- 依赖事实：`react-virtuoso ^4.18.4` 已在 `package.json`  dependencies（评审已核）；同款用法参照 `src/app/(dashboard)/tack/hooks/page.tsx:179` 与 `src/components/file-browser/file-tree.tsx`。
- 未引入第二种虚拟化方案；≤100 行行为与改动前完全一致。

### P38 #3 — stopTask 从吞错同步布尔改为可观测 async mutation

改动前事实（已核）：hook 内 `api.agent.cancel(task.id).catch(() => {})` 吞错 + 同步返回 boolean（旧 useUnifiedTasks.ts:279—295）；页面点击即派发，无确认、无 pending、无失败面。

改动后契约（`src/lib/tasks/useUnifiedTasks.ts`）：

- 新导出 `taskStopKey(task)` = `` `${kind}:${id}` ``（useUnifiedTasks.ts:28—30），pending 集合与错误记录共用此 key，单一真源。
- 停止能力单一真源 `STOPPABLE_KINDS` + `canStopTask(kind, status)`（useUnifiedTasks.ts:16—26）：仅 `agent` 有真实取消端点（`api.agent.cancel`）；profile-card 的取消端点已被后端移除，故 active 的 profile-card 在归一化处即规范为 `canStop=false`，行不再渲染「确认后无效果」的假停止入口（2026-07-26 审计返修，原为 `isActiveStatus(status)`）。
- `stopTask: (task) => Promise<boolean>`（useUnifiedTasks.ts:310—343）：
  - `canStop === false` 或 kind 不在 `STOPPABLE_KINDS`（防御性兜底）→ resolve `false`，不调 API。
  - ref 级防重入：同 key 并发派发直接 resolve `false`（`stopPendingRef`），`stoppingTasks` 为其 state 镜像供行渲染。
  - `await api.agent.cancel(task.id)`：失败 → `stopErrors[key] = err`、resolve `false`、**不 invalidate**——错误不再被吞，也绝不误报成功；成功 → 清除该 key 旧错误、`await queryClient.invalidateQueries({ queryKey: ['active-sessions'] })`、resolve `true`。
- `UnifiedTasksResult` 新增 `stoppingTasks: ReadonlySet<string>`、`stopErrors: Record<string, unknown>`；`errorsBySource/unavailableSources/staleSources/refetch` 等 T1-E 契约字段原样保留，轮询预算（15s/3s）未动。

行级 UI（`src/components/tasks/task-row.tsx`）：

- 行内两段确认（FileTree/P31 同款高密度档）：一段「停止」（`aria-label = tasks.action.stopTask`，含任务名）→ 二段「确认停止 + 取消」；取消不派发（task-row.tsx:180—232）。
- 行级 pending：`stopping` 时按钮 disabled + `aria-busy` + spinner + `tasks.action.stopping` 文案（确认段与普通段都覆盖）。
- 失败面：`stopError != null` 时行内 `role="alert"` 错误条 + 「重试」按钮，点击直接重新派发（task-row.tsx:156—169）；重试成功由 hook 清除错误。
- 兼容面：`onStop` prop 类型放宽为 `(task) => void | boolean | Promise<void | boolean>`，`stopping`/`stopError` 为可选——另一消费方 `src/app/(dashboard)/tasks/page.tsx:272`（T9-C 文件，不在白名单）**零改动**通过 typecheck，并自动获得两段确认行为（见 §5 风险）。

页面接线（page.tsx:49, 214—224）：`stopping={stoppingTasks.has(taskStopKey(task))}`、`stopError={stopErrors[taskStopKey(task)]}`、`onStop={stopTask}`。

### P38 #5 — 合流来源口径说明

- 落点：列表底部新增 `<p className="text-xs text-neutral-500">{t('tasks.all.sourcesNote')}</p>`（page.tsx:396，注释标注条目号）。
- 口径文案（zh）：「合流口径：各来源取后端最近列表；其中 Profile Card 与例程运行各取最近 50 条，更早的历史不在本页显示。」——与 hook 内真实客户端 limit 一一对应：`getProfileCards({ limit: 50 })`（useUnifiedTasks.ts:90）、`routines.recentRuns(50)`（useUnifiedTasks.ts:101）；overview/agent/activeSessions 无客户端显式 limit，文案未对其虚报数字。六语均为真实翻译（见 §3）。

## 2. 状态诚实核对

- loading：4 条 `CardSkeleton h-24` 骨架（未动）；error：全部来源无数据时 `EmptyState + retry`（未动）；empty：区分筛选/真空（未动）。
- partial/stale：T1-F 的 `UnifiedTaskSourceHealth`（unavailable=alert / stale=status 双细条）保留在页首（page.tsx:231—235），本轮未触碰；回归由既有 `all-page.test.tsx` source-health 套件钉住。
- 停止操作三态诚实：pending 可见（行级 disabled + busy）、失败可见（行内 alert + 可重试）、成功不靠本地臆测（任务状态由后续 3s/15s 轮询与 invalidate 反映，本地不伪造状态跃迁）。
- a11y 增补：停止按钮 `aria-label` 带任务名；pending `aria-busy`；失败 `role="alert"`；两段确认全程为原生 `<button>`（ui/Button），键盘可达。

## 3. 六语 i18n

新增 7 个 key，六语（en/ja/ko/ru/zh-TW/zh）全部为非空真实翻译，非英文占位：

- `tasks.action.stopTask`（含 `{name}` 插值）、`stopConfirm`、`stopCancel`、`stopping`、`stopFailed`、`stopRetry`、`tasks.all.sourcesNote`。
- 审计结果：en/zh 全量等键（0 diff）；ja/ko/ru/zh-TW 与 en 的差异为既有 154-key paradigms 债务（commands.md #89 登记），本轮未扩大；7 个新 key 在六语均存在、非空、非与英文同文。

## 4. 测试

| 文件 | 变化 | 覆盖 |
|---|---|---|
| `src/__tests__/components/task-row-stop.test.tsx` | 新建 5 例 | 两段确认才派发、取消不派发、pending disabled+aria-busy、失败 role=alert+重试再派发、canStop=false 无停止控件 |
| `src/__tests__/lib/use-unified-tasks.test.ts` | 扩展 9 例 | 成功 resolve true + invalidate + 无错误、in-flight pending key 可见、失败保留错误不 invalidate、重试成功清错、不可停止 kind/canStop 不调 API、同 key 并发拒绝、`taskStopKey` 形状；审计返修新增 3 例：active(running/pending) profile-card 归一化为 `canStop=false`、active agent session 仍 `canStop=true`、对归一化后的 active profile-card 调 `stopTask` resolve false 且 `api.agent.cancel` 零调用 |
| `src/__tests__/tasks/all-page.test.tsx` | 扩展 6 例 | ≤100 行无 virtuoso、>100 行 virtuoso 且 101 行全渲染、虚拟化按 filtered 而非全量、行 props 接线（onStop/stopping/stopError 按 key 精确到行）、sourcesNote 渲染；TaskRow mock 增加 props 捕获、补 `taskStopKey`/react-virtuoso mock |

自检执行（本 worktree，`node_modules` 为指向主检出的 symlink，未跟踪未修改）：

- 定向 Vitest：`task-row-stop` + `use-unified-tasks` + `all-page` → **3 files / 34 tests 全过**（审计返修后复跑，含新增 3 例 profile-card canStop 回归）。
- `src/__tests__/tasks/` 全目录回归（含 overview-page-source-health 等 TaskRow/hook 相邻消费方）→ **8 files / 34 tests 全过**。
- `npm run typecheck`（tsc --noEmit）→ **零错误**（审计返修后复跑）。
- 定向 ESLint（6 个改动源/测试文件）→ **0 errors**；1 个 warning（`react-hooks/exhaustive-deps`，tasks useMemo 缺 `overview` 依赖）为 HEAD 既有（T1-E 报告 §3 已对 HEAD 对照确认），本轮未引入、按最小改动原则未动该依赖数组。
- `git diff --check` → 通过（审计返修后复跑）。
- 六语同构与占位扫描 → 见 §3，全部通过；diff 内无 TODO/FIXME/lorem/占位文本。

## 5. 风险与已知边界

- **行为外溢到 P36 `/tasks`**：TaskRow 是共享行组件，`tasks/page.tsx:272` 的停止按钮自动获得两段确认 + pending + 失败面（其不传 `stopping/stopError`，确认与派发仍正确，失败时无行内错误条——T9-C 可在其批次接入 hook 新字段）。该文件未改一字，typecheck 与 tasks/ 测试回归通过。
- **profile-card 的 canStop（2026-07-26 审计返修，已根修）**：根因是 normalize 曾按 `isActiveStatus` 给 active profile-card 标 `canStop=true`，但后端已移除其取消端点，TaskRow 因此渲染「两段确认后无可观察结果」的假停止入口。修复落在统一归一化的单一真源：`STOPPABLE_KINDS`（当前仅 `agent`）+ `canStopTask()`，profile-card 一律 `canStop=false`；`stopTask` 对无端点 kind 保留防御性兜底（resolve false、不调 cancel API）。agent 的真实 `api.agent.cancel` pending/error/retry 语义未动，由既有 6 例 stopTask 测试钉住。
- **virtuoso 与 window scroll**：采用 `useWindowScroll`（与 T6-B 一致），行高随内容可变由 virtuoso 默认测量处理；`computeItemKey` 保证过滤/轮询更新时行身份稳定。
- **hook 契约变化**：`stopTask` 签名由同步 boolean 变为 `Promise<boolean>`，两个消费方（all/page、tasks/page）均已验证兼容；`UnifiedTasksResult` 仅增字段不删字段，T1-E 来源健康契约不受影响。
- 未开始 T9-E；未触碰共享 API/路由/全局 CSS/配置/Docker/main；无 commit/push/deploy/端口/外网/子 agent。

## 6. 文件清单（全部在白名单内）

修改：

- `src/lib/tasks/useUnifiedTasks.ts`（+64/−14：stopTask 根修 + taskStopKey + stoppingTasks/stopErrors + STOPPABLE_KINDS/canStopTask 停止能力单一真源）
- `src/app/(dashboard)/tasks/all/page.tsx`（virtuoso 阈值分支 + renderTaskRow 接线 + sourcesNote）
- `src/components/tasks/task-row.tsx`（两段确认 + pending/aria-busy + 失败 alert/重试 + aria-label）
- `src/__tests__/lib/use-unified-tasks.test.ts`、`src/__tests__/tasks/all-page.test.tsx`（扩展）
- `messages/{en,ja,ko,ru,zh-TW,zh}.json`（各 +7 key，净增 7 行/文件）

新建：

- `src/__tests__/components/task-row-stop.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t9d-tasks-all-implementation.md`（本报告）

未跟踪但未触碰内容：`node_modules`（指向主检出的只读使用 symlink）、`agentic/.../prompts/prompt-112-t9d-tasks-all-desktop.md`（本 prompt，会话开始前已存在）。
