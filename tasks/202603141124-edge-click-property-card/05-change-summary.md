# 修改說明

## 改動文件
| 文件 | 說明 |
|------|------|
| `graph/page.tsx` | 新增 edgeDetail 狀態、handleEdgeClick 處理器、edge selected 樣式、邊屬性卡面板 |
| `files/page.tsx` | FileGraphView 新增 onEdgeClick prop、edge:click 處理器、edge selected 樣式、邊屬性浮動卡 |

## 邊屬性卡內容
- 類型（帶 edge type 對應顏色）
- 來源節點（帶類型圓點，可點擊跳轉到節點屬性卡）
- 目標節點（同上）
- 方向箭頭顯示
