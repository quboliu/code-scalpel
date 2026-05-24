# 現狀分析：Agent 前端對話界面（D1）

## 當前前端架構

- Next.js 14 App Router + TypeScript + Tailwind CSS
- Radix UI / shadcn 組件庫
- Zustand 狀態管理 + TanStack React Query 數據獲取
- Lucide 圖標庫
- Sonner toast 通知
- 自定義 i18n（英文/中文）

## 可複用的模式

1. **API 客戶端**：`src/lib/api.ts` — fetchApi 封裝，統一 token 注入
2. **Codeset Detail Layout**：`src/app/(dashboard)/codesets/[id]/layout.tsx` — tab 導航模式
3. **Q&A 頁面**：`src/app/(dashboard)/graph-db/[codesetId]/qa/page.tsx` — 對話式 UI 參考
4. **i18n**：`src/lib/i18n.tsx` — en/zh 雙語消息

## 已有 UI 組件

Button, Card, Input, Textarea, Badge, Skeleton, ScrollArea, Tabs, Tooltip, Dialog

## Agent 後端 API（已實現）

- `POST /api/v1/projects/:id/agent/analyze` → `{session_id, status}`
- `POST /api/v1/projects/:id/agent/ask` → `{session_id, status}`
- `GET /api/v1/agent/sessions/:id` → 會話詳情含 result
- `GET /api/v1/agent/sessions/:id/steps` → 步驟列表
- `POST /api/v1/agent/sessions/:id/cancel` → 取消
- `GET /api/v1/agent/strategies` → 策略列表
