# 現狀分析

## 當前設計問題

### 配色
- 主色 `239 84% 67%`（飽和紫藍色）過於搶眼，不夠專業
- 背景色 `0 0% 98%` 過白，缺少層次
- 灰色系列缺乏溫度

### 排版
- 標題層級差異不夠明顯
- 行間距偏緊
- 缺少統一的 font-weight 層級

### 導航欄
- nav item 之間間距過緊
- active 狀態使用 bg-accent 過於突兀
- 搜索框佔比不合理

### 卡片
- `shadow-sm` 陰影過於明顯
- hover 效果單一（僅 border-primary/30）
- padding 過大（p-6）

### 按鈕
- `rounded-md` 不夠圓潤
- primary 按鈕色彩過飽和

### Badge
- `font-semibold` 過重
- 尺寸偏大

### 間距
- 整體內容區域 max-width 不夠大
- 頁面內容過於緊湊
