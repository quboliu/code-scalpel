# 方案設計

## GitHub 風格改動
1. 移除 Card 包裹，使用邊框分隔
2. 文件樹：更緊湊的行高，文件/文件夾圖標更精簡
3. 代碼視圖：GitHub 配色（淺灰背景行號區 + 白色代碼區），行號可點擊
4. 頂部顯示文件路徑麵包屑，帶文件大小和行數
5. 移除獨立的 header/title 區域，直接進入文件樹+內容

## 圖譜過濾功能
- 在文件樹上方添加「僅顯示有圖譜的文件」開關
- 調用 catalogSummary API 獲取所有有圖譜的文件路徑
- 過濾時隱藏無圖譜的文件和空目錄

## 性能優化
1. 將 onNodeClick 用 useRef 包裹，避免作為 useEffect 依賴
2. 將 `allNodes.find()` 替換為 Map 查找
3. G6 graph 實例用 ref 管理，數據更新時用 `graph.setData + graph.render` 而非銷毀重建
4. 減少 useEffect 依賴項，使用 stable references
5. 節點狀態清除改為批量操作
