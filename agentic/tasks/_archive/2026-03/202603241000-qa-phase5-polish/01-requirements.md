# 需求分析：QA Phase 5 收尾

## Task ID
202603241000-qa-phase5-polish

## 需求背景
Agent-Based QA 系統的核心功能（RAG 檢索、Cypher 執行、Markdown 渲染、查詢結果表格）已實現。Phase 5 為收尾階段，需完善三個方面：錯誤處理、Token 用量顯示、i18n 翻譯鍵完善。

## 目標
1. **錯誤處理增強**：區分網絡斷開、LLM 超時、LLM 拒絕等錯誤類型，提供重試按鈕
2. **Token 用量顯示**：後端 token 使用數據透傳到前端並展示
3. **i18n 完善**：確保 QA 頁面新增組件的字符串支持雙語

## 非目標
- 不修改 Agent 頁面（`/agent`）
- 不修改導航結構
- 不新增 `/chat` 路由（Plan 原定的 chat 頁面已由 qa + agent 覆蓋）

## 影響範圍
- 後端：`pkg/rag/types.go`（PipelineMetadata 增加 token 字段）、`pkg/rag/pipeline.go`（透傳 token）、`pkg/api/graph/dto.go`（QAResponse）
- 前端：`web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx`（錯誤處理 + token 顯示）、`web/app/src/lib/api.ts`（類型更新）

## 驗收標準
1. LLM 請求失敗時顯示分類錯誤信息（網絡/超時/其他）並提供重試按鈕
2. QA 回答卡片底部顯示 token 用量（prompt + completion + total）
3. 所有新增 UI 字符串支持中英文
4. `go build ./...` 和 TypeScript 編譯通過
