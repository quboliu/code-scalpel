# 現狀分析

## 性能問題根因
1. `FileGraphView` 組件的 `useEffect` 依賴了 `renderNodes` 和 `renderEdges`（useMemo 結果），每次 visibleNodeIds 變更都會銷毀重建整個 G6 圖
2. `allNodes.find()` 在 edge mapping 中是 O(n) 每條邊，大量邊時是 O(n*m)
3. `renderNodes.forEach` 在 node:click handler 中遍歷所有節點清除狀態
4. `onNodeClick` 作為 useEffect 依賴但每次渲染都是新的引用

## 設計問題
- 文件樹被 Card 包裹，padding 過大
- 代碼視圖也被 Card 包裹，不夠緊湊
- 行號和代碼的間距過大
- 缺少圖譜過濾功能
