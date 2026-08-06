# 現狀分析

## 涉及的圖譜可視化位置
1. `codesets/[id]/graph/page.tsx` — 主圖譜頁面，使用 G6 渲染
2. `codesets/[id]/files/page.tsx` — 文件分析視圖的 FileGraphView 組件

## 當前行為
- 節點：支持點擊、雙擊、右鍵菜單，點擊後顯示屬性卡
- 邊：無點擊交互，無屬性卡
