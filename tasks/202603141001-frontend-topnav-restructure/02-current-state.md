# 現狀分析

## 當前功能實現位置
- 導航佈局：`src/app/(dashboard)/layout.tsx` — 左側側邊欄 + 頂部移動端 header
- 路由結構：
  - `/projects` — 項目列表
  - `/projects/new` — 新建項目
  - `/projects/[id]/*` — 項目詳情子頁面（overview、upload、graph、files、qa、profile、studio）
  - `/templates` — 模板中心（文檔 + 圖形混合）
  - `/templates/[templateId]` — 模板詳情
  - `/observability` — 可觀測中心（單頁面）
- i18n：`src/lib/i18n.tsx` — 1214 行，包含 en/zh 雙語
- API 客戶端：`src/lib/api.ts` — 所有 API 端點

## 關鍵代碼路徑
- 側邊欄包含兩級導航：工作區級 + 項目級
- 項目 ID 從 URL 路徑提取：`pathname.match(/\/projects\/([^/]+)/)`
- 認證守衛在 dashboard layout 中實現
- 移動端使用漢堡菜單覆蓋層

## 已知問題
- 側邊欄佔用水平空間，限制內容區寬度
- 模板頁面文檔和圖形類型混合展示
- 可觀測性頁面過長，信息密度高

## 受影響的模塊
- 全部 dashboard 子路由頁面中的 Link 組件
- landing page 中的快速入口鏈接
- 觀測性頁面中指向項目的鏈接
- Studio 中指向模板的鏈接
