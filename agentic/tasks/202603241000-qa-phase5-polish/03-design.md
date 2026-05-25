# 方案設計：QA Phase 5 收尾

## 變更點清單

### 1. Token 用量透傳（後端 → 前端）

**`pkg/rag/types.go`**：PipelineMetadata 增加 TokenUsage 字段
```go
type PipelineMetadata struct {
    Steps   []PipelineStep `json:"steps"`
    TotalMs int64          `json:"total_ms"`
    Usage   *TokenUsage    `json:"usage,omitempty"` // 新增
}
type TokenUsage struct {
    PromptTokens     int `json:"prompt_tokens"`
    CompletionTokens int `json:"completion_tokens"`
    TotalTokens      int `json:"total_tokens"`
}
```

**`pkg/rag/pipeline.go`**：`Answer()` 將 `completion.Usage` 寫入 metadata

**`web/app/src/lib/api.ts`**：PipelineMetadata 類型增加 usage 字段

### 2. 錯誤處理增強（前端）

**`web/app/.../qa/page.tsx`**：
- 錯誤分類：根據 error message 區分 network/timeout/其他
- 重試按鈕：在錯誤框中添加重試按鈕，點擊重新發送上一個問題
- 錯誤圖標：不同類型使用不同圖標

### 3. Token 用量顯示（前端）

**`web/app/.../qa/page.tsx`**：
- 在助手消息底部（chain 之後、sources 之前）顯示 token 信息
- 小字顯示：`Tokens: 1234 (prompt: 1000 + completion: 234)`

## 回滾方案
所有改動為增量性質，`git revert` 即可回滾。
