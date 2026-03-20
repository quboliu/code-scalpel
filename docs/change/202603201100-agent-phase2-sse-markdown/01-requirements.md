# 需求分析：Agent Phase 2 — SSE 實時推送 + Markdown 渲染 + 會話歷史

## 需求背景

Phase 1 Agent 使用 2 秒輪詢獲取進度，Markdown 報告使用 `whitespace-pre-wrap` 渲染，無會話歷史。
本次升級提升用戶體驗。

## 目標

1. 後端新增 SSE 流式端點，實時推送步驟事件
2. Agent 引擎增加事件廣播機制
3. 前端使用 SSE 替代輪詢，步驟實時出現
4. 引入 react-markdown + remark-gfm 渲染報告
5. Agent 頁面增加會話歷史列表

## 非目標

- WebSocket（SSE 足夠，且與現有 QA 模式一致）
- 多 Agent 協作
- 圖譜聯動

## 驗收標準

1. `GET /agent/sessions/:id/stream` 返回 SSE 事件流
2. 事件類型：step_start, step_complete, session_done, error
3. 前端觸發分析後通過 SSE 實時接收步驟
4. 報告以 react-markdown 渲染（支持表格、列表、代碼塊）
5. Agent 頁面顯示最近 10 條會話歷史
6. `go build` 和 `npm build` 通過
