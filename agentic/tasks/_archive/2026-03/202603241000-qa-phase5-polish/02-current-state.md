# 現狀分析：QA Phase 5 收尾

## 錯誤處理現狀
- QA 頁面 catch 塊統一顯示 amber 色錯誤框，無法區分錯誤類型
- 無重試機制（用戶需手動重新輸入問題）
- 後端 `result.error` 直接透傳顯示

## Token 用量現狀
- 後端 `pkg/generation/provider.go` 已有 `TokenUsage` 結構體（PromptTokens/CompletionTokens/TotalTokens）
- `pkg/generation/deepseek.go` 的 `extractTokenUsage()` 已從 API 回應中解析 token 數據
- `CompletionResult` 包含 `Usage TokenUsage` 字段
- **斷裂點**：`pkg/rag/pipeline.go` 的 `Answer()` 方法拿到 `CompletionResult` 後未保存 token 到 `PipelineMetadata`
- `PipelineMetadata` 只有 `Steps` 和 `TotalMs`，無 token 字段
- 前端 `QAResponse` 類型無 token 相關字段
- 前端無任何 token 顯示 UI

## i18n 現狀
- 項目使用 `web/app/src/lib/i18n.tsx` 管理翻譯，支持 `t()` 函數和 `zh ?` 內聯模式
- QA 頁面使用 `zh ?` 內聯模式（與項目其他頁面一致）
- 新增的 `QueryResultsTable` 組件已有雙語支持
- 需確保錯誤處理和 token 顯示的新字符串也有雙語

## 關鍵代碼路徑
1. `pkg/rag/pipeline.go:Answer()` → 調用 `llm.CompleteStream()` → 獲得 `CompletionResult`（含 Usage）→ 構建 `AnswerResult`（丟失 Usage）
2. `pkg/api/graph/service.go` → 調用 pipeline.Answer() → 構建 `QAResponse`
3. `web/app/.../qa/page.tsx` → 解析 QAResponse → 渲染消息
