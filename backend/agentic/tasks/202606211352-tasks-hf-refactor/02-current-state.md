# 02 现状分析

## 文档信息

- Task ID: 202606211352-tasks-hf-refactor
- 需求标题: Tasks 子页面 HF 化展示重构
- 日期: 2026-06-21
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/tasks/layout.tsx` 提供 Tasks 顶层标签导航。
- 目标页面:
  - `tasks/all/page.tsx`
  - `tasks/agent/page.tsx`
  - `tasks/routines/page.tsx`
  - `tasks/routines/[id]/page.tsx`
  - `tasks/services/page.tsx`
- 共享组件: `web/app/src/components/hf/*`、`web/app/src/components/tasks/*`。
- i18n: `web/app/src/lib/i18n.tsx`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `tasks/all/page.tsx` | 全部任务聚合、筛选、搜索、停止/打开操作 | 是 |
| `tasks/agent/page.tsx` | Agent 观测统计、工具统计、工作流、最近会话 | 是 |
| `tasks/routines/page.tsx` | 例程列表、新建、启停、触发、fork、删除 | 是 |
| `tasks/routines/[id]/page.tsx` | 例程详情、调度信息、运行历史 | 是 |
| `tasks/services/page.tsx` | 服务健康、快捷链接、Worker 池、指标 | 是 |
| `lib/i18n.tsx` | 双语文案 | 是，补充例程页面 key |
| `components/hf/*` | HF 共享设计系统 | 暂无必须改动 |
| `components/tasks/task-row.tsx` | 任务行与实时流 | 尽量不改，避免破坏功能 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
Tasks 页面
  -> React Query / Zustand / API client
  -> useUnifiedTasks 或 api.observability / api.routines
  -> 页面内筛选、排序、状态展示、操作按钮
```

### 2.2 关键调用说明

- `tasks/all` 通过 `useUnifiedTasks()` 聚合分析、生成、Agent、Profile Card、Routine、QA 任务；保留 `TaskRow` 的 SSE/QA live 提示和停止动作。
- `tasks/agent` 通过 `api.observability.getAgent()` 每 5 秒轮询。
- `tasks/routines` 通过 `api.routines.list()` 每 15 秒轮询，并用 mutation 执行 create/update/trigger/remove/fork。
- `tasks/routines/[id]` 通过 `api.routines.get()` 与 `api.routines.runs(id, 50)` 轮询详情与历史。
- `tasks/services` 通过 `api.observability.get()` 每 5 秒轮询，服务链接按当前 hostname 和端口组装。

## 3. 当前实现机制

### 3.1 功能行为

- 全部任务页已有搜索、状态、语言、类型筛选，但筛选组件仍是旧式顶部条。
- Agent 页是传统卡片和表格布局，缺少统一页头与 HF 密度。
- 例程列表页有完整管理功能，但文案大多硬编码中文，且使用 amber/orange 色调。
- 例程详情页展示基本信息和运行历史，缺少统一页头、空态和加载态。
- 服务页完整展示健康、快捷链接、Worker 池、指标，但视觉仍是传统大卡片。

### 3.2 关键逻辑

- 任务实时流在 `TaskRow` 内部，目标页只负责传入 `showLive` 与 `onStop`。
- 例程新建表单内部加载 handler 列表，submit 时按 `kind` 组装 body。
- 例程公共 fork 受当前用户 ID 与 owner 判断影响。
- 服务页的名称、详情、指标标签已有 fallback 翻译机制。

### 3.3 已有保护/约束

- React Query 保留轮询和缓存。
- `useUnifiedTasks` 在部分源失败时优雅降级，避免整页空白。
- `TaskRow` 负责运行中任务耗时刷新和 SSE abort 清理。

## 4. 已知问题

- 五个子页面与金标准页面密度和骨架不一致。
- `tasks/routines` 与 `[id]` 不是完整双语。
- 本地 presentation 色调有 amber/orange，和本次“去金”要求冲突。
- Loading/error/empty state 不是统一 HF 组件。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- HF 共享组件已存在并可直接复用，无需新增设计系统组件。

### 5.2 相关接口

- 无需改接口；所有 API client 调用保持原样。

### 5.3 相关配置

- 无配置依赖。

### 5.4 相关表结构 / 存储结构

- 无数据库变更。

## 6. 上下游影响

### 6.1 上游依赖

- 依赖现有后端 observability、agent、routines API 返回形状。
- 依赖当前 i18n provider 与 shadcn 基础按钮。

### 6.2 下游影响

- 下游仅为浏览器 UI 体验与 reviewer 截图验收。
- 不影响 API、任务执行、例程调度或服务状态采集。

## 7. 现状结论

- 当前方案是否满足需求: 功能满足，但视觉与 i18n 不满足。
- 主要缺口: HF 骨架、FilterRail、密集列表/卡片、统一空/错/加载态、例程双语。
- 后续设计重点: 只替换展示层和文案，保留数据流与操作 handler。
