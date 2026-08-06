# 05 交付总结与闭环 — /tasks 页面重构

## 任务目标

重构 `/tasks` 页面：解决「不够全面」与「逻辑/布局杂乱、交互低级」，新开分支开发后只替换前端容器上线。

## 变更说明

### 信息架构：7 tab → 4 tab
- 总览 `/tasks`、全部任务 `/tasks/all`、Agent 分析 `/tasks/agent`、服务监控 `/tasks/services`
- 移除 `active/`、`jobs/`、`generation/`、`profile-cards/`（能力并入总览 hero + 全部任务表 + 预警区）

### 统一任务中心聚合（修复全面性）
- 新增 `web/app/src/lib/tasks/types.ts`：`UnifiedTask` 归一化模型 + 状态归一/配色
- 新增 `web/app/src/lib/tasks/useUnifiedTasks.ts`：聚合 analysis jobs / generation runs / agent sessions（含实时 active）/ profile-card jobs / 前端 QA → 统一列表 + 计数 + 统一停止派发
- 新增共享组件 `web/app/src/components/tasks/`：`task-badges`（kind/status 徽章）、`task-stat`（KPI）、`task-row`（统一行 + SSE 实时流）、`task-filters`（kind chip + 状态/语言 + 搜索）

### 各页
- 总览：KPI 条 + 「进行中」实时聚合 hero（可按 kind 筛选、可停止）+ 类型摘要卡 + 卡住预警
- 全部任务：统一可筛选/搜索/排序列表，支持 `?kind=` 预置过滤
- Agent / 服务监控：沿用数据维度
- i18n：新增 `tasks.*` / `layout.tasksAll` 中英双份，去硬编码（旧 active 中文 / profile-cards 英文）

### 连带修复
- 限流对齐（15s 快照 + 免费端点实时）、优雅降级、agent 耗时小数点取整
- 重定向 `codesets/[id]` 内一处 `/tasks/profile-cards` → `/tasks/all?kind=profile-card`

## 闭环验收

| 验收项 | 状态 |
| --- | --- |
| 一处看到全部类型进行中任务、可筛选、可停止 | ✅ |
| tab 7→4；i18n 中英完整无硬编码遗留 | ✅ |
| 全部任务支持 kind/状态/语言/项目筛选与排序 | ✅ |
| `next build` + 单测通过 | ✅ 100/100 |
| 前端容器替换后线上 `/tasks` 系列正常渲染（症状级浏览器验证） | ✅ |
| 用户反馈 agent 耗时小数点 | ✅ 已修 |

## 已知约束（非阻塞）

- 聚合数据基于各来源「最近列表」，受后端 recent/active 条数上限约束（已在全部任务页注脚明示）。
- 受共享限流器（0.2 req/s）约束，jobs/generation/profile-card 快照刷新周期为 15s；运行中 agent 经免费端点 + SSE 保持实时。若后续需要更快的全量刷新，可考虑后端加一个聚合端点或调整限流（属 follow-up，本次不改后端）。

## 状态：已闭环
