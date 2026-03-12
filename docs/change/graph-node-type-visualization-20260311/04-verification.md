# 部署與驗證

## 構建檢查

- `npx next build` ✅ 成功，0 錯誤
- Go 後端無改動，無需重新構建

## 部署步驟

1. `docker compose build frontend` — 重新構建前端鏡像
2. `docker compose up -d frontend` — 重啟前端容器

## 驗證項

### 自動驗證

- [x] TypeScript 編譯通過
- [x] Next.js 生產構建通過
- [x] Docker 鏡像構建成功
- [x] 容器啟動正常

### 需手動驗證

- [ ] 打開知識圖譜頁面，確認不同類型節點呈現不同形狀和顏色
- [ ] Package 節點為紫色菱形
- [ ] Function/Method 節點為綠色圓形
- [ ] Class/Struct 節點為藍色/青色矩形
- [ ] Interface 節點為淺紫色菱形
- [ ] 底部圖例正確顯示所有 13 種類型
- [ ] 搜索結果列表中顯示類型顏色點和類型名稱
- [ ] 節點詳情面板中 type 行顯示彩色 Badge
- [ ] 展開/收合/搜索/篩選功能正常無回歸
