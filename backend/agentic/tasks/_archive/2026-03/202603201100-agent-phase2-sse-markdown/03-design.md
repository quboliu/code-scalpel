# 方案設計：Agent Phase 2

## SSE 事件設計

```
event: step_start
data: {"step_number":1,"tool_name":"list_packages","reasoning":"..."}

event: step_complete
data: {"step_number":1,"tool_name":"list_packages","status":"success","duration_ms":1200}

event: session_done
data: {"status":"success","result":"...markdown report..."}

event: error
data: {"error":"..."}
```

## 後端架構

### 事件廣播器（`pkg/agent/broadcaster.go`）
- `Engine` 持有 `sync.Map[sessionID → []chan Event]`
- 步驟完成時向所有訂閱者發送事件
- SSE handler 訂閱 → 收到事件 → 寫入 response → client 斷開時取消訂閱

### SSE 端點
- `GET /api/v1/agent/sessions/:id/stream`
- 設置 SSE headers，訂閱事件通道，循環寫入事件
- 會話已結束時直接返回最終狀態

## 前端架構

### SSE 客戶端
- `api.agent.stream()` async generator，複用 `qaStream` 模式
- 觸發分析 → 獲得 session_id → 建立 SSE 連接 → 實時更新步驟

### react-markdown
- 安裝 `react-markdown` + `remark-gfm`
- 替換 `whitespace-pre-wrap` 為 `<ReactMarkdown>`

### 會話歷史
- 新增 `GET /api/v1/projects/:id/agent/sessions` 端點（後端）
- 前端顯示最近 10 條會話卡片
