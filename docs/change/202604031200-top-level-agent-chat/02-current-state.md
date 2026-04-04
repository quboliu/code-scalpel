# 现状分析：顶级 Agent 对话入口

## 任务信息

- Task ID: 202604031200-top-level-agent-chat
- 日期: 2026-04-03

## 前端现状

### 路由与布局

- 登录后重定向到 `/codesets`（硬编码在 `login/page.tsx` 中的 `router.push('/codesets')`）
- Dashboard 布局：`(dashboard)/layout.tsx` → `ImmersiveProvider` → `ImmersiveLayout`（TopNavbar + main）
- 根路由 `/` 是未登录的营销页面

### TopNavbar 结构

- 左侧：Logo + "Code Scalpel" 文字
- 中部：5 个导航项（Codesets / Doc Templates / Graph Templates / Agent Workbench / Tasks）
- 右侧：语言切换 + 用户下拉菜单
- **没有助手入口**

### 状态管理

- 仅有 `useAuthStore`（Zustand + persist）
- 没有全局对话状态 store

### 现有 Agent 对话 UI

- 位于 `/codesets/[id]/agent/page.tsx`（1000+ 行）
- 功能丰富：策略卡片、自由提问、多会话并行、SSE 流式、工具调用展示
- **强绑定 projectId**：所有 API 调用都需要 `projectId` 参数
- 使用 `useAgentStream` hook 管理 SSE 连接
- 会话历史通过 API 获取（最近 10 条）

## 后端现状

### Agent API 端点

- 所有端点挂在 `/projects/:id/agent/` 下，**projectID 必传**
- Handler 层严格校验 UUID，无效则 400
- 没有不绑定项目的 Agent 端点

### Agent Engine

- `RunAsk(ctx, projectID, userID, query, options)` — projectID 是必传的 `uuid.UUID`
- `RunAnalyze(ctx, projectID, userID, strategy, options)` — 同上
- Engine 内部将 projectID 传递给 SessionStore、Loop、Memory 等所有组件

### 数据库模型

- `AgentSession.ProjectID` 字段是 `not null` 约束
- 所有 session 必须属于某个 project

### System Prompt

- `system_prompt.go` 中的 `PromptContext` 要求 `ProjectID`
- 环境信息段会注入："当前项目 ID：xxx"和"所有工具都需要 project_id 参数"
- 无项目 ID 时无法构建完整的 system prompt

### Memory 系统

- `FileMemoryStore` 按 projectID 分目录存储
- `Search(projectID, query, limit)` — 强依赖 projectID
- 没有全局/跨项目的记忆机制

### 工具注册

- 20+ 工具分三类：graph（Neo4j）、file（文件系统）、generation
- 大部分工具需要 projectID 作为参数来定位数据源
- 没有"项目管理"级别的工具（如列出所有项目、切换项目）

## 核心差距

| 维度 | 现状 | 目标 |
|------|------|------|
| 入口 | 绑定在具体项目下 | 全局入口，登录后首页 |
| projectID | 必传，not null | 可选，顶级 Agent 可跨项目或无项目运行 |
| Memory | 按项目隔离 | 需要全局记忆 + 项目记忆两层 |
| System Prompt | 单项目上下文 | 全局顾问角色 + 动态项目切换 |
| 工具集 | 项目级工具 | 需新增平台级工具（列出项目、切换上下文等） |
| 对话持久化 | 仅服务端 session | 需要前端 + 服务端双重持久化 |
| 前端形态 | 仅页面内 | 全屏 + 悬浮小窗双形态 |
| 导航 | 无助手入口 | 动画图标 + 可交互 |
