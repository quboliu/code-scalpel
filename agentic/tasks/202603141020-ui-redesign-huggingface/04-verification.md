# 部署與驗證

## 構建檢查
- `npm run build` 通過，31 個路由全部編譯成功

## Docker 部署
- `docker compose build frontend` 成功
- `docker compose up -d frontend` 成功
- `http://localhost:3000` 返回 200

## 設計改動驗證
以下改動需要手動在瀏覽器中驗證：
- [ ] 配色從飽和紫藍轉為暖色深灰+琥珀色
- [ ] 導航欄更緊湊（h-12），背景帶半透明模糊效果
- [ ] 用戶頭像使用漸變色圓形（amber→orange）
- [ ] 卡片無陰影，圓角更大（rounded-xl）
- [ ] 按鈕使用 bg-foreground/text-background（深色主按鈕）
- [ ] Badge 更小巧（text-[11px]），方角（rounded-md）
- [ ] Tab 導航使用 pill 風格（淺灰背景+白色 active）
- [ ] 語言切換器深色 active 狀態
- [ ] 整體間距更寬鬆
- [ ] Favicon 更新為深灰底+琥珀色圖標
