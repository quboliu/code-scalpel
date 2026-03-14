# 需求分析

## 需求背景
當前圖譜可視化只支持節點點擊顯示屬性卡，需要邊也支持點擊和屬性卡。

## 目標
在所有使用知識圖譜可視化的地方（graph/page.tsx 和 files/page.tsx 的 FileGraphView），統一支持邊的點擊和屬性卡展示。

## 影響範圍
- `codesets/[id]/graph/page.tsx` — 主圖譜頁面
- `codesets/[id]/files/page.tsx` — 文件分析視圖的 FileGraphView

## 驗收標準
1. 點擊邊時顯示邊屬性卡（類型、來源節點、目標節點）
2. 點擊邊時邊高亮
3. 點擊畫布時清除邊選中狀態
4. 點擊節點時清除邊選中狀態
5. npm run build 無錯誤
