# 現狀分析：Agent Phase 2

## 已有 SSE 基礎設施

### 後端（Go）
- `pkg/api/graph/handler.go`：`writeSSEEvent()` 函數，設置 SSE headers
- `pkg/generation/deepseek.go`：`CompleteStream()` 消費上游 SSE

### 前端（TypeScript）
- `lib/api.ts`：`qaStream()` async generator，使用 `ReadableStream` 解析 SSE
- 已有完整的 SSE 行解析邏輯（event + data 行）

## Agent 引擎現狀

- 異步 goroutine 執行，fire-and-forget
- 步驟通過 `SessionStore.RecordStep()` 持久化到 DB
- 前端每 2 秒輪詢 `getSession` 和 `getSteps`

## 改造要點

- 引擎需增加事件通道，步驟完成時通知等待中的 SSE handler
- SSE handler 需持有通道引用，監聽事件並寫入 HTTP response
- 使用 `sync.Map` 在引擎中管理活躍會話的事件通道
