# Lane C / T1-F 监控数据健康态 — 生产代码报告

分支：`feat/202607192147-kimi-uiux-lane-c-t1f-monitor-stale`，起始 HEAD `b4291e12172631f0e3ecf2664c87194db204425b`（护栏四项已核对通过，唯一未跟踪项为 Codex 预置 `node_modules` symlink）。

## 逐文件改动

1. `src/components/tasks/task-data-health-notice.tsx`（新建）
   - 唯一健康提示原语 `TaskDataHealthNotice`，props 精确为 `{ variant: 'unavailable' | 'stale'; children: ReactNode; testId?: string; className?: string }`。
   - unavailable：`role="alert"` + `AlertCircle` + 原红色细条全部 class 逐字保留；stale：`role="status"` + `AlertTriangle` + 原 amber 细条全部 class 逐字保留。
   - 两者均 `aria-atomic="true"`，图标 `aria-hidden="true"`；`className` 经既有 `cn` 合并；零新增依赖、零新视觉语言。

2. `src/components/tasks/unified-task-source-health.tsx`
   - 两条内联 div 改用 `TaskDataHealthNotice`；DOM role、`data-testid`（`unified-task-sources-unavailable` / `unified-task-sources-stale`）、文案 key 与参数、视觉 class 全部不变。
   - props 增加可选 `className?: string`，根容器 `cn('space-y-2', className)`；两数组皆空时仍返回 null。

3. `src/app/(dashboard)/tasks/all/page.tsx`
   - `useUnifiedTasks()` 额外解构 `unavailableSources`、`staleSources`。
   - `header` 之后、筛选/列表 grid 之前渲染 `<UnifiedTaskSourceHealth … className="mb-5" />`；健康时组件返回 null，无空 margin。
   - loading / error / empty / list / refresh / filter / stop 行为未动。

4. `src/app/(dashboard)/tasks/agent/page.tsx`
   - 整页错误条件由 `error || !data` 改为仅 `!data`；无 data 时仍原 EmptyState（error message 与 retry 保留）。
   - data 存在且 error 非空时，`pageHeader` 后渲染 stale 细条 `testId="agent-data-stale"`，文案 `t('tasks.dataHealth.refreshFailedAt', { date: formatDate(data.generated_at, locale) })`。
   - 旧卡片、表格、会话内容继续渲染；15s query / queryKey / queryFn / 刷新按钮未动。

5. `src/app/(dashboard)/tasks/services/page.tsx`
   - `useQuery` result 额外解构 `dataUpdatedAt`；整页错误条件由 `error || !data` 改为仅 `!data`；无 data 时仍原 EmptyState（error message 与 retry 保留）。
   - data 存在且 error 非空时，`pageHeader` 后渲染 stale 细条 `testId="services-data-stale"`，文案 `t('tasks.dataHealth.refreshFailedAt', { date: formatDate(new Date(dataUpdatedAt).toISOString(), locale) })`。
   - 旧服务卡、快速链接、worker 池、metrics 继续渲染；15s query / queryKey / queryFn / 刷新按钮未动。

## 状态矩阵

| 场景 | 之前 | 之后 |
| --- | --- | --- |
| all：部分来源失败 | 无任何提示 | header 下红/琥珀细条列出不可用/过期来源，列表照常 |
| agent：背景 refetch 失败（有旧 data） | 整页被 EmptyState 替换，旧数据误删 | 旧内容保留 + `agent-data-stale` 琥珀细条（含 `generated_at` 时间） |
| services：背景 refetch 失败（有旧 data） | 整页被 EmptyState 替换，旧数据误删 | 旧内容保留 + `services-data-stale` 琥珀细条（含 `dataUpdatedAt` 时间） |
| agent/services：无缓存且失败 | 整页错误 | 不变（`!data` 仍整页 EmptyState + retry） |
| 恢复成功 | — | error 清除，stale 细条随重渲染自然消失 |

## 轮询守恒

agent 与 services 均保持 `refetchInterval: 15000`，queryKey、queryFn、刷新按钮逐字未动；useUnifiedTasks 侧 3s/15s 轮询零触碰；未新增 API、fallback、timeout 或 workaround；未新增内联 `zh ?`。

## 验证

- `git diff --check`：通过（无输出）。
- `npm run typecheck`（`tsc --noEmit`）：通过，零错误。
- `npx eslint`（仅上述五个生产 TSX 文件）：通过，零告警。
- 翻译 key（`tasks.dataHealth.refreshFailedAt`）与测试按分工由 Codex 后续负责，本次未触碰 messages 与测试。

## 白名单与最终工作区状态

改动严格限于白名单六个路径（五个生产文件 + 本报告）。报告写完后真实 `git status --short`：

```
 M src/app/(dashboard)/tasks/agent/page.tsx
 M src/app/(dashboard)/tasks/all/page.tsx
 M src/app/(dashboard)/tasks/services/page.tsx
 M src/components/tasks/unified-task-source-health.tsx
?? agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1f-monitor-stale.md
?? node_modules
?? src/components/tasks/task-data-health-notice.tsx
```

与白名单逐项相符：四个修改 + 两个新建均在允许清单内，`node_modules` 为 Codex 预置 symlink，未触碰。

## Codex 独立审计与接管验证

Codex 已逐行复核五个生产 TSX 文件。Kimi 对 `error && data`、`!data` 与恢复后 error 清除的三态处理符合此前 TanStack Query Core 运行时探针结果；`/tasks/all` 只消费 T1-E 已冻结的来源健康契约；15s/3s 轮询、queryKey、queryFn、刷新、筛选和停止逻辑均未漂移。生产代码无需纠正。

执行纪律方面，Kimi 在自检时把 typecheck 与 ESLint 并行运行，违反本项目 CPU 重门禁必须串行的约定。两者虽快速全绿且没有仓库副作用，Codex 仍不把该次并行结果作为最终证据，已按“定向 Vitest → typecheck → ESLint”顺序串行重跑。

Codex 接管后补齐：

- 六语言 `tasks.dataHealth.refreshFailedAt`，每种语言仅新增该一个非空 key。
- `tasks/all-page.test.tsx`：部分来源点名、列表表面保留、健康时无空 margin。
- `tasks/agent-page.test.tsx`：背景失败保留旧 dashboard、最近成功响应时间、恢复后提示消失、无缓存整页错误、15s 守恒。
- `tasks/services-states.test.tsx`：背景失败保留服务卡、`dataUpdatedAt` 时间、恢复后提示消失、无缓存整页错误、15s 守恒。
- 既有 `/tasks` 来源健康测试随共享原语重构一并回归。

独立验证：定向 Vitest 分两次串行执行，共 5 files / 10 tests 通过（含既有 services i18n 回归）；typecheck 通过；9 个生产/测试 TSX 文件 ESLint 0 errors / 0 warnings；`git diff --check` 通过；新增内联 `zh ?` 扫描为零。六语言首轮脚本因数组引用比较产生既有数组假阳性并 fail-closed，改为 JSON 深比较后确认每种语言精确只变化目标 key，产品文件未因此改动。
