# 02 现状分析 — /tasks 现有实现

## 路由结构（7 tab）

入口 `web/app/src/app/(dashboard)/tasks/`：

| 文件 | tab | 内容 | 数据源 |
| --- | --- | --- | --- |
| `layout.tsx` | — | 标题 + 7 个 tab 横向导航 | — |
| `page.tsx` | 总览 | 5 张跳转卡片（数字摘要） | `api.observability.getSummary()` |
| `active/page.tsx` | 进行中 | agent session（SSE 实时流）+ 前端 store QA 任务 | `api.agent.listActiveSessions()` + `useTaskStore` |
| `jobs/page.tsx` | 分析任务 | 按状态/语言分布 + 卡住清单 + 最近任务 | `api.observability.get()` |
| `generation/page.tsx` | 生成任务 | 摘要卡 + 指标 + 最近运行 | `api.observability.get()` |
| `agent/page.tsx` | Agent 会话 | 摘要 + 工具调用表 + token + 工作流 + 最近会话 | `api.observability.getAgent()` |
| `profile-cards/page.tsx` | Profile Cards | active/stale/recent 三段 | `api.observability.getProfileCards()` |
| `services/page.tsx` | 服务监控 | 服务健康 + 快捷链接 + worker 池 + 指标 | `api.observability.get()` |

## 数据层（前端可拿到的归一化字段）

所有任务源都带 `id / project_id / project_name / status / created_at`，可归一化：

- 分析 jobs：`ObservabilityOverview.jobs.recent[] / stalled[]`（`ObservabilityJob`：含 language/progress/attempts）
- 生成 runs：`ObservabilityOverview.generation.recent[]`（`ObservabilityGenerationRun`：含 mode/target_kind/artifact_count）
- agent sessions：`AgentObservabilityResponse.recent[]`（`ObservedAgentSession`）+ 实时 `api.agent.listActiveSessions()`
- profile-card jobs：`ProfileCardObservabilityResponse.active/stale/recent[]`（`ObservedProfileCardJob`：可 cancel）
- 前端 QA：`useTaskStore.tasks`（含 currentTool/lastStreamText 实时流字段，可 cancel）

结论：**统一聚合可在前端完成，无需改后端。**

## 关键问题定位（证据）

1. **全面性断裂**：`active/page.tsx` 只合并 backend agent sessions + 前端 QA；jobs/generation/profile-cards 的 processing 态不进此页。
2. **i18n 不一致**：`active/page.tsx` 硬编码中文（"当前正在运行的所有任务…"）；`profile-cards/page.tsx` 整页硬编码英文（Total/Processing/Open/Stop）。
3. **交互低级**：全部列表为静态卡片堆叠，无筛选/搜索/排序/分页；总览页 5 卡与子页数字重复。
4. **状态色/Badge 风格分散**：各页自定义 `serviceTone/languageTone/getStatusColor`，不统一。

## 复用资产

- `lib/utils.ts`：`cn` / `formatDate(locale)` / `getStatusColor(status)`
- `components/ui/`：card / badge / button / select(原生) / input / tabs(radix) / skeleton / scroll-area / dialog / tooltip
- `lib/i18n.tsx`：扁平 key，en 块（~L184 起）+ zh 块（~L1022 起）；`layout.tasks*` 已有 key
- `useTaskStore`：`tasks` / `cancelTask`

## 外部引用

- `codesets/[id]/page.tsx:631` → `/tasks/profile-cards`（需重定向到合并后视图）
- `__tests__/tasks/services-i18n.test.tsx`（测 services i18n，需保持 key 可用）
- `top-navbar.tsx:51` → `/tasks`（入口，保持）
