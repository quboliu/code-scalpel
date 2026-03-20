# 需求分析：Agent 前端對話界面（D1）

## 需求背景

Agent Phase 1 後端已完成（ReAct 引擎、API 端點、預定義策略），但尚無前端界面。
用戶需要通過 Web UI 觸發分析、查看進度和結果。

## 目標

1. 在 codeset detail 頁面新增 Agent tab
2. 提供策略選擇卡片（一鍵分析入口）
3. 提供自由提問輸入框
4. 顯示分析進度和執行步驟
5. 以 Markdown 渲染最終報告

## 非目標

- SSE/WebSocket 實時推送（使用輪詢代替）
- 歷史會話列表（Phase 2）
- 圖譜聯動（Phase 2）

## 影響範圍

| 文件 | 變更類型 |
|------|---------|
| `src/lib/api.ts` | 新增 agent API 客戶端和類型 |
| `src/lib/i18n.tsx` | 新增 agent 相關 i18n 鍵 |
| `src/app/(dashboard)/codesets/[id]/layout.tsx` | 新增 Agent tab |
| `src/app/(dashboard)/codesets/[id]/agent/page.tsx` | 新增頁面 |

## 驗收標準

1. Agent tab 在 codeset detail 導航中可見
2. 策略卡片可點擊觸發分析
3. 自由提問可輸入並提交
4. 分析進度自動輪詢更新
5. 執行步驟可展開查看
6. 最終報告以 Markdown 渲染
7. `npm run build` 通過
