# 方案設計

## HuggingFace 設計語言分析

### 配色
- 主色：暖黃/琥珀色系（FF9D00 附近），而非冷色
- 背景：純白 #FFFFFF，配合 #F5F5F4 的次級背景
- 文字：接近純黑 #1F2937，次級文字 #6B7280
- 邊框：極淡的 #E5E7EB
- 成功/運行：綠色系
- 錯誤/失敗：紅色系

### 排版
- 系統字體棧（Source Sans Pro / system-ui）
- 標題粗體 700，正文 400
- 較大的行高（1.6+）

### 組件特徵
- 卡片：極淡邊框，無陰影或極微陰影，hover 時微微上移
- 按鈕：較大圓角（rounded-lg），柔和的背景色
- Badge：小巧，rounded-full，輕量配色
- 導航：扁平化，active 使用底部線條或微妙背景
- 間距：寬鬆，大量留白

## 改動計畫
1. globals.css — 更新全部 CSS 變量配色
2. button.tsx — 更大圓角，柔和色彩
3. card.tsx — 移除默認陰影，更微妙的邊框
4. badge.tsx — 更小字號，更輕量
5. top-navbar.tsx — HuggingFace 風格導航
6. language-toggle.tsx — 更精緻的切換器
7. 各頁面組件 — 更新間距和樣式
