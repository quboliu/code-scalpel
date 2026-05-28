# 03 方案设计 — /tasks 信息架构重构

## 候选方案对比

- **方案 A（采纳）全面重构 IA + 统一聚合**：7 tab 收敛为 4 个以用户意图为中心的视图，新建统一聚合层。彻底解决两个问题，改动最大。
- 方案 B 仅重做导航+总览：治标，子页杂乱与全面性断裂仍在。
- 方案 C 逐页提升：保留 7 tab，全面性问题无法解。

用户已确认采纳方案 A + 统一聚合视图。

## 最终方案：4 tab 信息架构

| 路由 | tab | 职责 |
| --- | --- | --- |
| `/tasks` | 总览 | KPI 条 + 「进行中」实时聚合 hero（全类型，可按 kind 筛选 + 停止）+ 各类型摘要卡 + 卡住/失败预警 |
| `/tasks/all` | 全部任务 | 统一可筛选/搜索/排序的全类型任务表（kind / status / language / project / 时间排序） |
| `/tasks/agent` | Agent 分析 | agent 专属深度分析（工具统计/token/工作流/会话），重整视觉+i18n |
| `/tasks/services` | 服务监控 | 基础设施健康/worker 池/快捷链接/指标，重整视觉+i18n |

**移除路由**：`active/`、`jobs/`、`generation/`、`profile-cards/`（其能力并入总览 hero + 全部任务表 + 预警区；明细仍跳 `/codesets/...`）。
**新增路由**：`all/`。

## 统一聚合层

新增 `web/app/src/lib/tasks/`：

- `types.ts`：
  ```
  type TaskKind = 'analysis' | 'generation' | 'agent' | 'profile-card' | 'qa'
  interface UnifiedTask {
    kind: TaskKind
    id: string
    projectId?: string
    projectName?: string
    status: string            // 归一: running/pending/success/failed/cancelled/stalled
    rawStatus: string
    progress?: number
    language?: string
    createdAt?: string
    elapsedMs?: number
    meta: { label: string; value: string }[]   // kind 专属附加信息
    detailHref?: string
    canStop: boolean
    live?: { tool?: string; text?: string }     // agent/qa 实时流
  }
  ```
- `useUnifiedTasks.ts`：用 React Query 并行取 `observability.get()`、`getAgent()`、`getProfileCards()`、`listActiveSessions()`，叠加 `useTaskStore`，归一化为 `UnifiedTask[]`；导出 `{ tasks, running, byKind, counts, isLoading, error, refetch }`。`refetchInterval` 3s（进行中视图）/5s。
- 去重：agent 实时 session 与 agent recent 以 id 去重，前端 QA 与 backend session 沿用现有 `sessionId` 去重逻辑。

## 共享展示组件

`web/app/src/components/tasks/`：

- `TaskKindBadge`：kind → 图标+色（analysis/generation/agent/profile-card/qa 统一色板）
- `TaskStatusBadge`：归一 status → 统一色（复用并扩展 `getStatusColor`）
- `TaskRow`：一行任务（kind badge / 项目 / 状态 / 进度或耗时 / live 指示 / open & stop 操作），总览 hero 与全部任务表共用
- `TaskStat`：KPI 数字卡
- `TaskFilters`：kind 多选 chip + status 下拉 + language 下拉 + project 搜索框（受控，状态在页面）

## 各页设计

### 总览 `/tasks`
1. KPI 条（4）：进行中总数 / 卡住 / 今日失败 / agent 成功率（聚合自各 summary）
2. 「进行中」hero：`running` 列表 + kind 过滤 chip + 空态；agent/qa 行显示 live 流；可停止任务带停止按钮
3. 各类型摘要卡（analysis/generation/agent/profile-card）：mini 数字 + 「查看全部」跳 `/tasks/all?kind=xxx`
4. 预警区：卡住 jobs（`jobs.stalled`）+ stale profile-cards 合并清单

### 全部任务 `/tasks/all`
- 顶部 `TaskFilters`；下方 `TaskRow` 列表（默认按 createdAt 倒序，可切换）
- URL query `?kind=` 预置过滤（供总览卡片跳入）
- 明示「数据基于各来源最近列表」注脚（受后端条数上限约束）

### Agent 分析 `/tasks/agent`、服务监控 `/tasks/services`
- 保留现有数据维度与 query；统一卡片/Badge/状态色；补齐 i18n；去硬编码。

## 布局 `layout.tsx`
- tab 由 7 → 4；改用统一 chip 样式（沿用现有 `bg-muted/50` 容器风格，保持视觉一致）。

## 接口/数据结构变更
- 无后端接口变更。仅前端新增 `UnifiedTask` 类型与聚合 hook。

## 兼容性 / 回滚
- 删除路由前已确认外链仅 1 处，改为指向 `/tasks/all?kind=profile-card`。
- 回滚：`git revert` 本分支 commit 或切回 main 重新构建镜像替换容器即可，无数据迁移。

## i18n
- 新增 `tasks.*` 与 `tasksHub.*` key（中英双份）：kind 标签、过滤器、KPI、空态、全部任务表头、进行中文案。
- 删除仅被移除页使用的孤儿 key；保留 services/agent 仍用的 key（保 `services-i18n.test.tsx` 通过）。

## 验证方案
- 类型检查 + `npm run build`
- 运行 `web/app` 下 tasks 相关单测
- 构建镜像替换 `codescalpel-frontend`，浏览器实测 `/tasks`、`/tasks/all`、`/tasks/agent`、`/tasks/services` 渲染与筛选/停止交互（症状级验证）
