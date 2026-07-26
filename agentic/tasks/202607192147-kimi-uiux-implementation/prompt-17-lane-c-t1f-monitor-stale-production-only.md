# Kimi K3 机械执行包：Lane C / T1-F 监控数据健康态生产代码

你是受 Codex 监督的 Kimi Code K3。本次只实施 T1-F 的生产代码：统一任务健康提示视觉语义，并让 `/tasks/all`、`/tasks/agent`、`/tasks/services` 对部分失败或背景刷新失败保持诚实。翻译与测试由 Codex 后续负责。设计裁决已经冻结，不是讨论题；护栏通过并完成精确读取后立即编辑，禁止扩大调研。

## 1. 固定工作区与护栏

- 工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 必须处于分支：`feat/202607192147-kimi-uiux-lane-c-t1f-monitor-stale`
- 起始 HEAD 必须是：`b4291e12172631f0e3ecf2664c87194db204425b`
- 开始时只运行并核对：`pwd`、`git branch --show-current`、`git rev-parse HEAD`、`git status --short`。
- 唯一允许的未跟踪项是 Codex 预置的 `node_modules` symlink；不得修改、删除或 stage。若其他条件不符，立即停止且不得写文件。

## 2. 精确读取范围

只读：

- `src/components/tasks/unified-task-source-health.tsx`
- `src/app/(dashboard)/tasks/all/page.tsx`
- `src/app/(dashboard)/tasks/agent/page.tsx`
- `src/app/(dashboard)/tasks/services/page.tsx`
- `src/lib/utils.ts`（只确认 `formatDate` 签名）

不得读取 messages、测试、其他页面、依赖源码或冻结评审全文。已冻结事实：TanStack Query 背景 refetch 失败时 `error != null` 且旧 `data` 保留；成功恢复后 error 清除。`AgentObservabilityResponse.generated_at` 是最近成功响应时间；services query 的 `dataUpdatedAt` 是最近一次成功写入缓存的时间戳。

## 3. 唯一可写边界

只允许修改或创建：

1. `src/components/tasks/task-data-health-notice.tsx`（新建）
2. `src/components/tasks/unified-task-source-health.tsx`
3. `src/app/(dashboard)/tasks/all/page.tsx`
4. `src/app/(dashboard)/tasks/agent/page.tsx`
5. `src/app/(dashboard)/tasks/services/page.tsx`
6. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1f-monitor-stale.md`

禁止修改 messages、测试、hook、types、package/lockfile、commands、Git 配置或其他源码；禁止 commit/push/rebase/merge；禁止服务、Docker、端口、浏览器、外部请求或 subagent。

## 4. 已定案的生产契约

### 4.1 提取唯一健康提示原语

新建 `TaskDataHealthNotice`，props 精确为：

```ts
interface TaskDataHealthNoticeProps {
  variant: 'unavailable' | 'stale'
  children: ReactNode
  testId?: string
  className?: string
}
```

- unavailable：`role="alert"`、`AlertCircle`、沿用当前红色细条全部 class。
- stale：`role="status"`、`AlertTriangle`、沿用当前 amber 细条全部 class。
- 两者保留 `aria-atomic="true"`；图标 `aria-hidden="true"`。
- 用既有 `cn` 合并 `className`；不得新增依赖或新视觉语言。

重构 `UnifiedTaskSourceHealth` 的两条内联 div 改用该原语，DOM role、test id、文案和视觉 class 不变；给其 props 增加可选 `className?: string`，根容器用 `cn('space-y-2', className)`。健康时仍返回 null。

### 4.2 `/tasks/all` 部分来源失败

- 从 `useUnifiedTasks()` 额外取得 `unavailableSources`、`staleSources`。
- 页头 `header` 之后、筛选/列表 grid 之前渲染 `UnifiedTaskSourceHealth`，传入两数组并设 `className="mb-5"`。
- 健康时组件自身返回 null，不产生空 margin。
- 现有 loading / 全部无 data 的 error / empty / list / refresh / filter / stop 行为一律不动。

### 4.3 `/tasks/agent` 背景失败保留旧数据

- 15s query、queryKey、queryFn、刷新按钮完全不动。
- loading 分支后，把整页错误条件从 `error || !data` 改为仅 `!data`；无 data 时仍显示原 EmptyState，error message 与 retry 均保留。
- data 存在且 error 非空时，在 `pageHeader` 后渲染 stale `TaskDataHealthNotice`，`testId="agent-data-stale"`。
- 文案固定调用：

```ts
t('tasks.dataHealth.refreshFailedAt', {
  date: formatDate(data.generated_at, locale),
})
```

- 旧卡片、表格和会话内容必须继续渲染；恢复成功后 error 清除，细条自然消失。

### 4.4 `/tasks/services` 背景失败保留旧数据

- 从既有 `useQuery` result 额外取得 `dataUpdatedAt`；15s query、queryKey、queryFn、刷新按钮完全不动。
- loading 分支后，把整页错误条件从 `error || !data` 改为仅 `!data`；无 data 时仍显示原 EmptyState，error message 与 retry 均保留。
- data 存在且 error 非空时，在 `pageHeader` 后渲染 stale `TaskDataHealthNotice`，`testId="services-data-stale"`。
- 文案固定调用：

```ts
t('tasks.dataHealth.refreshFailedAt', {
  date: formatDate(new Date(dataUpdatedAt).toISOString(), locale),
})
```

- 旧服务卡、快速链接、worker 与 metrics 必须继续渲染；恢复成功后细条消失。

## 5. 明确禁止的顺手改动

- 不做 P37 后续时间戳、tone、表头、工作流链、网格等 T9 项。
- 不做 P38 status 深链、URL 同步、停止 mutation、虚拟化、来源上限等 T4/T9 项。
- 不做 P41 排序、canonical URL、PromQL、颜色、网格等 T9 项。
- 不改任何 15s/3s 轮询；不新增 API、fallback、timeout 或 workaround；不新增内联 `zh ?`。

## 6. 执行与停止边界

1. 护栏通过后只读五个允许文件。
2. 第一轮写工具调用完成共享原语与四个既有文件改动；不要先输出长计划。
3. 运行 `git diff --check`、`npm run typecheck`、只针对五个生产 TSX 文件的 ESLint。
4. 写简短报告：逐文件改动、状态矩阵、15s/3s 守恒、验证、白名单。
5. **报告写完后**再运行一次 `git status --short`，在报告中记录包含报告自身与 symlink 的真实最终状态；随后只核白名单并停止。

完成标准：三页均不再静默或误删旧数据；共享提示语义一致；无缓存仍整页错误；恢复后 stale 提示消失；零轮询漂移、零越界写入。终端只报告结果，不提出新方案。
