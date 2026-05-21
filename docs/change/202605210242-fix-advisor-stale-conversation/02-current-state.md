# 现状分析

## 文档信息

- Task ID: 202605210242-fix-advisor-stale-conversation
- 日期: 2026-05-21

## 关键代码路径

| 文件 | 角色 |
| --- | --- |
| `pkg/agent/advisor.go` | `AdvisorEngine`：advisor 对话/消息的核心逻辑 |
| `pkg/api/advisor/handler.go` | advisor HTTP handler |
| `web/app/src/stores/useAdvisorStore.ts` | 前端 advisor 状态（zustand + persist） |
| `web/app/src/app/(dashboard)/assistant/page.tsx` | AI 助手页面 |

## 后端现状

### `AdvisorEngine.Chat()`（advisor.go:34-96）

```go
if conversationID != nil && *conversationID != uuid.Nil {
    convID = *conversationID
    var conv models.AdvisorConversation
    if err := a.db.First(&conv, "id = ? AND user_id = ?", convID, userID).Error; err != nil {
        return uuid.Nil, uuid.Nil, fmt.Errorf("conversation not found")  // ← 硬失败
    }
} else {
    // 创建新对话
}
```

带了 `conversationID` 但查不到时**直接返回错误**，handler（handler.go:62-66）
据此返回 HTTP 500。

### `GetConversation()`（advisor.go:141-151）

同样在查不到时返回 `conversation not found`，handler 返回 404。

## 前端现状

### `useAdvisorStore`（useAdvisorStore.ts）

- `conversationId` 通过 zustand `persist` 持久化：`partialize` 把
  `conversationId` 与 `mode` 写入 localStorage（键 `advisor-storage`，
  第 260-266 行）。
- `sendMessage`（第 66-194 行）：带 `conversationId || undefined` 调
  `api.advisor.chat`；成功后用 `resp.conversation_id` 覆盖
  （第 96 行）；失败进 catch，置 `stream.status='failed'` + error。
- `loadConversation`（第 205-215 行）：调 `api.advisor.getConversation(id)`，
  **catch 块为「Silently fail」空实现**——拿到 404 也不清理失效
  `conversationId`。
- `newConversation`（第 237-243 行）：把 `conversationId` 置 null——这是用户
  目前唯一的自救途径。

### API 层（api.ts）

- `ApiError`（api.ts:1102）携带 `status: number`；`fetchApi` 失败时抛
  `ApiError`。前端**能够**判断 HTTP 状态码（如 404）。

## 数据流 / 调用链（故障路径）

```text
localStorage(advisor-storage).conversationId = 7a83f9dc-...（失效）
  → sendMessage 带该 ID → POST /advisor/chat
  → AdvisorEngine.Chat() 查 advisor_conversations 无记录
  → return "conversation not found" → handler 500
  → 前端 catch → stream.status=failed, error="conversation not found"
  → 用户看到报错；因 ID 持久化，每次重试都重复此路径
```

## 已知问题

1. 后端 `Chat()` 对失效 `conversation_id` 硬失败（500），而非降级新建——
   一旦对话记录丢失，用户无法再发任何消息。
2. 前端 `loadConversation` 对 404 静默失败，不清理持久化的失效 `conversationId`，
   导致用户被永久卡死。

## 可能受影响的上下游

- `advisor.go` 的 `Chat()` 改动只影响 advisor 顾问；不涉及项目级 agent
  （`/projects/:id/agent/run`）。
- `useAdvisorStore.loadConversation` 被 `assistant/page.tsx`（页面打开时按
  持久化的 `conversationId` 加载历史）调用。
