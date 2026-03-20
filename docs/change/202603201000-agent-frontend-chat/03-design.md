# 方案設計：Agent 前端對話界面（D1）

## 頁面結構

```
/codesets/[id]/agent
├── 策略卡片區（3 張卡片：架構審查、變更影響、新人導讀）
├── 自由提問區（Textarea + 提交按鈕）
└── 會話結果區（進度、步驟列表、Markdown 報告）
```

## 交互流程

1. 用戶選擇策略卡片或輸入自由提問 → 調用 API → 獲得 session_id
2. 進入輪詢模式：每 2 秒查詢 session 狀態
3. 同時輪詢步驟列表，實時展示已完成的步驟
4. 會話結束後停止輪詢，渲染最終 Markdown 報告

## 狀態管理

使用 React Query 的 `refetchInterval` 實現輪詢：
- session 未終止時 2 秒輪詢
- 終止後停止

## Markdown 渲染

使用 `dangerouslySetInnerHTML` + 簡單的 Markdown-to-HTML 或直接展示 pre-formatted text。
（Phase 1 先用白底 pre 展示，後續可引入 react-markdown）

## 變更清單

1. `api.ts`：新增 `agent` 命名空間（analyze, ask, getSession, getSteps, cancel, strategies）
2. `i18n.tsx`：新增 `agent.*` 鍵
3. `codesets/[id]/layout.tsx`：新增 Agent tab
4. `codesets/[id]/agent/page.tsx`：新頁面
