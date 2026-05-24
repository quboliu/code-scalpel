# 修改說明

## 改了什麼
全面重設計 UI 視覺風格，對齊 HuggingFace 的設計語言。

## 為什麼這麼改
原設計配色飽和度過高、組件視覺重量過大、間距過緊，不夠專業。

## 改動了哪些文件

| 文件 | 改動 |
|------|------|
| `globals.css` | 全部 CSS 變量重新配色；新增 transition-lift 工具類；優化字體和行高 |
| `button.tsx` | 主按鈕改為深色（bg-foreground）；圓角改為 rounded-lg；尺寸微調 |
| `card.tsx` | 移除默認 shadow-sm；圓角改為 rounded-xl；padding 從 p-6 改為 p-5 |
| `badge.tsx` | 字號縮小至 11px；font-weight 降為 medium；圓角改為 rounded-md |
| `language-toggle.tsx` | 移除圖標；active 狀態改為深色；更精緻的邊框 |
| `top-navbar.tsx` | 高度從 h-14 改為 h-12；增加 backdrop-blur；用戶頭像改為漸變圓形 |
| `codesets/[id]/layout.tsx` | Tab 改為 pill 風格（淺灰背景+白色 active） |
| `tasks/layout.tsx` | 同上 pill 風格 tab |
| `graph-db/[codesetId]/layout.tsx` | 同上 pill 風格 tab |
| `(dashboard)/layout.tsx` | max-width 改為 1440px，增加 lg:px-8 |
| `page.tsx`（首頁） | header 高度對齊，增加 logo 圖標 |
| `favicon.svg` | 深灰底+琥珀色圖標 |

## 配置變更
無

## 回滾預案
`git revert` 即可
