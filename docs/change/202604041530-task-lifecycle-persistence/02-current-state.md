# 现状分析

## Task ID: 202604041530-task-lifecycle-persistence

## 当前实现

### QA 页面 (`qa/page.tsx`)
- `messages` 存储在 `useState` — 组件卸载即丢失
- SSE 通过 `api.graph.qaStream()` 发起 — 组件卸载后 fetch reader 被 GC
- 无取消功能
- 后端 QA 是同步流式处理：POST 请求触发计算，SSE 连接即计算生命周期

### Agent 页面 (`agent/page.tsx`)
- 使用 `useAgentStream` hook 管理 SSE
- hook 在 `useEffect` cleanup 中调用 `abortRef.current?.abort()`
- 后端 Agent 使用 `context.Background()` 独立运行，不受 SSE 断开影响
- Agent 的 stream endpoint 是 GET，可重新连接

### 任务中心 (`tasks/active/page.tsx`)
- 仅通过 `api.agent.listActiveSessions()` 轮询后端 Agent 会话
- 不感知 QA 任务
- 不与前端全局状态关联

## 关键差异

| 类型 | SSE 发起方式 | 后端生命周期 | 可重连 |
|------|-------------|-------------|--------|
| QA | POST（请求体触发计算）| 随连接断开而终止 | 否 |
| Agent | GET（订阅事件）| 独立运行 | 是 |

## 核心问题

1. QA：SSE 连接断开 = 后端停止计算，且无法重连
2. Agent：SSE 断开后事件丢失，但可通过 API 查询最终状态并重连
3. 无统一的全局任务管理机制
