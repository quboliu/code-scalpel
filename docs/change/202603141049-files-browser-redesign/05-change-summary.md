# 修改說明

## 改了什麼
1. 文件瀏覽器全面復刻 GitHub 設計風格
2. 新增「僅圖譜文件」過濾功能
3. 修復 Analysis 視圖性能卡死問題
4. 全局代碼字體替換為 Maple Mono

## 改動文件
| 文件 | 說明 |
|------|------|
| `codesets/[id]/files/page.tsx` | 全面重寫：GitHub 風格 + 圖譜過濾 + 性能優化 |
| `app/layout.tsx` | 移除 JetBrains Mono，導入 Maple Mono |
| `tailwind.config.js` | mono 字體棧改為 Maple Mono |
| `package.json` | 新增 @fontsource/maple-mono 依賴 |

## 性能優化細節
- G6 圖實例創建與數據更新分離，避免頻繁銷毀重建
- 節點查找從 O(n) 改為 Map O(1)
- 選中狀態清除從遍歷所有節點改為只清除前一個
- onNodeClick 回調用 useRef 穩定化
