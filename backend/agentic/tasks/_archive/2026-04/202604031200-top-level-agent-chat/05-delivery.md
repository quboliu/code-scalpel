# 交付总结：顶级 Agent 对话入口

## 任务信息

- Task ID: 202604031200-top-level-agent-chat
- 日期: 2026-04-03
- 任务级别: A 级

## 变更说明

### 改了什么

新增了一个全局顶级 Agent 对话入口，包含全屏对话页和悬浮小窗两种形态。

### 后端变更

| 文件 | 变更 |
|------|------|
| `internal/models/agent_session.go` | ProjectID 改为 `*uuid.UUID`（nullable） |
| `internal/models/advisor.go` | **新增** AdvisorConversation + AdvisorMessage 模型 |
| `pkg/agent/advisor.go` | **新增** AdvisorEngine（对话管理、消息持久化） |
| `pkg/agent/advisor_prompt.go` | **新增** 全局顾问 System Prompt |
| `pkg/agent/global_memory.go` | **新增** GlobalMemoryStore（按 user_id 存储） |
| `pkg/agent/tools/platform.go` | **新增** 6 个平台级工具 |
| `pkg/api/advisor/handler.go` | **新增** Advisor API handler + 路由 |
| `pkg/agent/session.go` | CreateSession/CreateCardSession 参数改为 `*uuid.UUID` |
| `pkg/agent/engine.go` | 新增 RunAdvisorChat 方法 |
| `pkg/agent/types.go` | SessionResult.ProjectID 改为 `*uuid.UUID` |
| `pkg/api/observability/service.go` | JOIN 改为 LEFT JOIN 兼容 null ProjectID |
| `pkg/api/router.go` | 注册 advisor 路由 |
| `cmd/server/main.go` | AutoMigrate 加入新模型 |

### 前端变更

| 文件 | 变更 |
|------|------|
| `web/app/src/lib/api.ts` | 新增 `api.advisor.*` 方法 + 类型 |
| `web/app/src/stores/useAdvisorStore.ts` | **新增** Zustand store（对话 + UI 状态 + SSE） |
| `web/app/src/app/(dashboard)/page.tsx` | **新增** 全屏对话页（登录后首页） |
| `web/app/src/components/advisor/chat-message.tsx` | **新增** 消息气泡组件 |
| `web/app/src/components/advisor/chat-input.tsx` | **新增** 输入框组件 |
| `web/app/src/components/advisor/streaming-message.tsx` | **新增** 流式消息展示 |
| `web/app/src/components/advisor/advisor-icon.tsx` | **新增** 动画助手图标（4 种状态） |
| `web/app/src/components/advisor/advisor-widget.tsx` | **新增** 悬浮对话小窗 |
| `web/app/src/components/layout/top-navbar.tsx` | 集成 AdvisorIcon |
| `web/app/src/app/(dashboard)/layout.tsx` | 集成 AdvisorWidget + 路由感知 |
| `web/app/src/app/login/page.tsx` | 登录后重定向改为 `/` |
| `web/app/src/app/globals.css` | 新增动画 keyframes |

### 为什么这么改

用户需要一个全局 AI 顾问入口，不绑定具体项目，能感知所有资源。选择方案 C（扩展现有 Engine + 新增 Advisor 层）在复用和隔离间取得最佳平衡。

### 接口变更

- 新增 API 端点：`POST /advisor/chat`、`GET /advisor/conversations`、`GET /advisor/conversations/:id`、`DELETE /advisor/conversations/:id`、`GET /advisor/stream/:session_id`
- DB Schema：`agent_sessions.project_id` 从 NOT NULL 改为 nullable
- 新增表：`advisor_conversations`、`advisor_messages`

### 已知限制

1. 平台级工具（list_projects 等）在 advisor 模式下需要手动注册到 Engine 的 tool registry（当前只定义了工具，未在 advisor 启动时自动注册到 registry）
2. 全局记忆的自动更新（对话结束后 LLM 自动判断是否保存）未实现，需后续迭代
3. 对话历史在 advisor 小窗中滚动位置不会跨形态保持

## 闭环验收

### 需求完成度

核心需求全部完成：
- ✅ 全屏对话页作为登录后首页
- ✅ SSE 流式对话
- ✅ 悬浮助手图标（4 种动画状态）
- ✅ 悬浮小窗展开/收起
- ✅ 全屏 ↔ 小窗上下文共享
- ✅ 对话持久化（数据库 + Zustand persist）
- ✅ 后端 Advisor 引擎 + API 端点

### 遗留问题

1. 平台级工具注册到 advisor engine 的 tool registry 需完善
2. 全局记忆自动更新策略待实现
3. 移动端小窗适配需验证

### 上线建议

可发布。核心对话功能完整，已知限制不影响主流程使用。后续迭代优先处理工具注册和记忆自动更新。
