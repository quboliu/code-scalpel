# 方案设计

## 文档信息

- Task ID: 202605210242-fix-advisor-stale-conversation
- 日期: 2026-05-21
- 任务分级: A 级（Bug 修复）

## 候选方案对比

### 后端：Chat() 遇到失效 conversation_id 怎么办

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A 降级新建对话 | 查不到则当作新对话创建 | **选定**。用户发消息永不因旧对话丢失而失败 |
| B 返回结构化错误码让前端重置 | 后端仍报错，前端识别后清 ID 重发 | 否决。需要前端二次往返，且后端单独打不通 |
| C 维持现状（500） | —— | 否决。即当前 bug |

### 前端：loadConversation 遇到 404 怎么办

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A 清理失效 conversationId | 404 时置 null，退回新对话 | **选定**。消除持久化失效 ID 的卡死 |
| B 维持静默失败 | —— | 否决。失效 ID 永久残留 |

## 最终方案

### 一、后端：`AdvisorEngine.Chat()` 降级新建（advisor.go）

把「带了 `conversationID` 但查不到 → 报错」改为「查不到 → 落入新建分支」：

```go
var convID uuid.UUID
if conversationID != nil && *conversationID != uuid.Nil {
    var conv models.AdvisorConversation
    if err := a.db.First(&conv, "id = ? AND user_id = ?", *conversationID, userID).Error; err == nil {
        convID = conv.ID
    }
    // 查不到：convID 保持 uuid.Nil，落入下方新建分支——
    // 对话记录已不存在时降级为开启新对话，而不是让用户发不出消息。
}
if convID == uuid.Nil {
    conv := models.AdvisorConversation{UserID: userID, Title: advisorTruncate(message, 100)}
    if err := a.db.Create(&conv).Error; err != nil {
        return uuid.Nil, uuid.Nil, fmt.Errorf("create conversation: %w", err)
    }
    convID = conv.ID
}
```

要点：

- 查询条件仍带 `user_id`，降级只会为**当前用户**新建属于自己的对话，不构成
  越权。
- 返回值 `convID` 是新对话 ID，handler 原样返回给前端；前端 `sendMessage`
  会用它覆盖本地 `conversationId`（既有逻辑），失效 ID 自动被替换。
- `GetConversation()` / `DeleteConversation()` 维持现状（查不到返回 404，
  对「读取/删除一个不存在的对话」而言 404 是正确语义）。

### 二、前端：`loadConversation` 清理失效 ID（useAdvisorStore.ts）

```ts
loadConversation: async (id: string) => {
    try {
        const resp = await api.advisor.getConversation(id)
        set({ conversationId: id, messages: resp.messages || [] })
    } catch (err) {
        // 对话已不存在：清掉持久化的失效 ID，退回「新对话」状态，
        // 避免用户被一个死对话 ID 永久卡住。
        if (err instanceof ApiError && err.status === 404) {
            set({ conversationId: null, messages: [] })
        }
    }
},
```

`ApiError` 从 `@/lib/api` 引入（已导出，携带 `status`）。

## 变更点清单

| # | 文件 | 变更 |
| --- | --- | --- |
| 1 | `pkg/agent/advisor.go` | `Chat()`：失效 `conversationID` 降级为新建对话 |
| 2 | `web/app/src/stores/useAdvisorStore.ts` | `loadConversation`：404 时清理失效 `conversationId`；引入 `ApiError` |

## 接口 / 数据结构 / 配置变更

- 无接口签名、数据库、配置变更。
- `POST /advisor/chat` 的行为变化：带失效 `conversation_id` 时由「500 报错」
  变为「成功并返回新 `conversation_id`」——属故障行为修正，对正常调用无影响。

## 兼容性影响

- 带有效 `conversation_id` 的调用：行为完全不变（续用原对话）。
- 不带 `conversation_id` 的调用：行为完全不变（新建对话）。
- 前端 `loadConversation` 仅在 404 分支新增清理逻辑，其他情况不变。

## 回滚方案

- 纯代码改动、无数据变更，`git revert` 本次提交即可完整回滚。

## 验证方案（含症状级验证）

- 后端 `go build` / `go vet`；前端 `tsc` / `next build`。
- 重建并部署 `server` / `frontend`。
- **症状级验证**（CLAUDE.md 调试纪律要求，对应需求症状）：
  1. 带一个数据库中不存在的 `conversation_id` 调 `POST /advisor/chat`——
     修复前 500，修复后应返回成功 + 新 `conversation_id`。
  2. 带不带 `conversation_id`、带有效 `conversation_id` 两种正常路径回归。
- 无头冒烟：`/assistant` 页面返回 200。
- 客户端目测（需用户）：清不清 localStorage 都能在 AI 助手正常发消息收到回复。
