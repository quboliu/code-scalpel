# 修改說明：Agent 前端對話界面（D1）

## 改了什麼

為 Agent 智能分析引擎構建前端界面，包含：

1. **Agent API 客戶端**：6 個方法（analyze, ask, getSession, getSteps, cancel, strategies）+ 3 個類型
2. **Agent 頁面**：策略選擇卡片 + 自由提問 + 步驟展示 + 報告渲染
3. **導航集成**：在 codeset detail tab 中新增 Agent 入口（Bot 圖標）
4. **i18n 支持**：25 個中英文鍵值對

## 改動了哪些文件

### 新增文件
| 文件 | 說明 |
|------|------|
| `src/app/(dashboard)/codesets/[id]/agent/page.tsx` | Agent 對話頁面（~280 行） |

### 修改文件
| 文件 | 說明 |
|------|------|
| `src/lib/api.ts` | 新增 agent 命名空間和類型 |
| `src/lib/i18n.tsx` | 新增 agent.* 鍵（中英文各 25 條） |
| `src/app/(dashboard)/codesets/[id]/layout.tsx` | 新增 Agent tab |

## 接口變更

無後端變更，純前端新增。

## 已知限制

1. 使用 2 秒輪詢獲取進度，非實時推送
2. Markdown 報告使用 `whitespace-pre-wrap` 渲染，暫未引入 react-markdown
3. 無歷史會話列表（當前僅顯示最近一次會話）
