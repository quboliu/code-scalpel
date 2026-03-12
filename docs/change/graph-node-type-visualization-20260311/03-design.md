# 方案設計：知識圖譜節點類型可視化

## 最終方案

使用 G6 的節點 `type` 屬性（內建形狀）和 `style.fill` 屬性（顏色），結合 `node.data.type` 動態決定每個節點的外觀。

### 類型 → 形狀 + 顏色映射

| 實體類型 | G6 形狀 | 主色 | 語義 |
|---------|---------|------|------|
| Package | diamond | #7c3aed (紫) | 組織單元 |
| File | rect | #64748b (灰) | 文件容器 |
| Class | rect | #2563eb (藍) | 類型定義 |
| Struct | rect | #0891b2 (青) | 類型定義 |
| Interface | diamond | #8b5cf6 (淺紫) | 抽象契約 |
| Function | circle | #059669 (綠) | 可調用實體 |
| Method | circle | #16a34a (淺綠) | 可調用實體 |
| Variable | circle | #d97706 (橙) | 數據存儲 |
| Constant | circle | #ea580c (深橙) | 數據存儲 |
| Enum | diamond | #dc2626 (紅) | 類型定義 |
| TypeAlias | rect | #6366f1 (靛) | 類型定義 |
| Field | circle | #f59e0b (黃) | 成員 |
| Parameter | circle | #78716c (灰棕) | 成員 |

### 設計原則

1. **形狀語義一致**：類/結構體用矩形（表示容器），函數/方法用圓形（表示行為），包/接口/枚舉用菱形（表示抽象）
2. **同類相近色**：函數/方法都是綠色系，類/結構體都是藍色系
3. **不再按 package 分配顏色**：改為按 type 分配顏色，因為 type 區分比 package 更有信息量

## 變更點清單

### 文件：`graph/page.tsx`

1. **新增** `NODE_TYPE_STYLES` 常量：定義每種類型的 shape + color
2. **修改** `renderVisibleGraph()`：節點構造時根據 `node.type` 設置 `style.type`（形狀）和 `style.fill`（顏色）
3. **修改** G6 初始化：`node.style` 中的默認樣式設為動態函數
4. **修改** 節點詳情面板：增加 type Badge 展示
5. **新增** 圖例組件：底部浮動圖例，顯示各類型的形狀和顏色
6. **刪除** `PACKAGE_COLORS` 和 `packageColorMap` 相關邏輯

## 兼容性影響

- 純前端改動，不影響後端
- 不影響圖譜交互邏輯（展開/收合/搜索/篩選）
- 搜索結果列表中增加 type 標籤，不影響現有功能

## 回滾方案

還原 `graph/page.tsx` 單文件即可。

## 驗證方案

1. `npx next build` 構建通過
2. Docker 重新部署後，打開知識圖譜頁面
3. 確認不同類型節點呈現不同形狀和顏色
4. 確認圖例正確顯示
5. 確認展開/收合/搜索/篩選功能正常
