# 01 需求分析 — /tasks 页面布局重构

## 背景

线上 `http://192.168.67.3:3000/tasks` 是任务中心入口。用户反馈两个问题：

1. **不够全面**：名为「进行中」的页面只覆盖 agent session + 前端 QA 任务，真正在跑的分析 jobs、生成 runs、profile-card 处理中任务都不在里面，无法在一处看到「全部进行中的任务」。
2. **逻辑/布局杂乱、显示与交互低级**：7 个 tab 按后端子系统切分而非用户意图；总览页与各子页数字重复；i18n 不一致（active 页硬编码中文，profile-cards 整页硬编码英文）；所有列表是静态卡片堆叠，无筛选/搜索/排序/分页；状态色与 Badge 风格各页不统一。

## 目标

- 全面重构信息架构：把 7 个后端视角 tab 收敛成以用户意图为中心的少数视图。
- 新建统一「任务中心」聚合视图：把 analysis jobs / generation runs / agent sessions / profile-card jobs / 前端 QA 任务汇总，可按类型 + 状态筛选，统一展示进度与停止操作。修复「不够全面」。
- 统一所有列表的筛选/搜索/排序/空态交互；统一状态色与 Badge；补齐中英 i18n。

## 非目标

- 不改后端：仅替换前端容器即可上线，聚合在前端用现有 API 拼装。
- 不引入新依赖。
- 不改 agent 专属深度分析（tool 统计/token/工作流）与服务监控的数据维度，只重整视觉与 i18n。

## 输入输出

- 输入：现有 observability API（`/observability/overview`、`/summary`、`/agent`、`/profile-cards`）、`agent.listActiveSessions`、前端 `useTaskStore`。
- 输出：重构后的 `/tasks` 路由族 + 共享聚合 hook/组件 + i18n key。

## 影响范围

- `web/app/src/app/(dashboard)/tasks/**`（页面与布局全部重写/调整）
- 新增 `web/app/src/lib/tasks/`（聚合 hook + 类型）与若干共享展示组件
- `web/app/src/lib/i18n.tsx`（新增 key，删除无用 key 需保持测试通过）
- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`（重定向被合并的子路由链接）

## 约束

- 纯前端改动，构建产物替换 `codescalpel-frontend` 容器。
- 保持现有设计系统（shadcn/ui + Tailwind tokens + 深色模式），不得引入第二套样式语言。
- 聚合数据受各 `recent`/`active` 列表后端返回条数上限约束，需在 UI 明示「基于最近列表」。

## 风险

- 删除子路由可能存在未发现的外链 → 已全仓搜索，仅 1 处需重定向。
- 客户端聚合多源数据的实时刷新与性能 → 复用 React Query + 合理 refetchInterval。

## 验收

- `/tasks` 总览能在一处看到全部类型的进行中任务，可按类型筛选并对可停止任务执行停止。
- tab 数量从 7 收敛；i18n 中英完整且无硬编码遗留。
- 全部任务视图支持按类型/状态/语言/项目筛选与排序。
- `npm run build` 与现有相关单测通过；前端容器替换后线上 `/tasks` 正常渲染。
