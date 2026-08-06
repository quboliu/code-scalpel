# 需求分析：CFG 提取 + 分析選項全棧暴露

## 需求背景

1. 階段一新增了 VTA 算法和標準庫過濾，但只在 CLI 可用，前端無法配置和展示
2. 能力報告指出 CFG（控制流圖）是當前最大短板——項目已有 SSA 但未利用 BasicBlock 提取控制流

## 目標

### A：分析選項全棧暴露（補齊階段一）
- API 層支持分析時指定調用圖算法（cha/rta/static/vta）和是否過濾標準庫
- 前端分析觸發 UI 提供算法和過濾選項
- Worker 讀取 Job 配置動態選擇算法和過濾策略

### B：函數級 CFG 提取與可視化
- 基於 SSA BasicBlock 提取每個函數的控制流圖
- 擴展 IR proto 支持 BasicBlock 節點和 CFG 邊類型
- Neo4j 存儲 CFG 數據
- API 提供函數級 CFG 查詢接口
- 前端在函數節點詳情中展示 CFG 可視化

## 非目標

- 不涉及數據流分析
- 不涉及動態分析（Trace/Profile）
- 不做跨函數 CFG

## 輸入輸出

- **輸入 A**：用戶在前端選擇算法和過濾選項 → API → Worker → 分析器
- **輸入 B**：Go 源碼 → SSA → BasicBlock → CFG
- **輸出 A**：分析結果使用用戶指定的算法和過濾配置
- **輸出 B**：前端顯示函數級 CFG 圖，包含基本塊、分支、循環

## 影響範圍

| 層級 | 模組 | 變更 |
|------|------|------|
| Proto | `proto/ir/v1/analysis.proto` | 新增 BasicBlock 節點類型和 CFG 邊類型 |
| 後端分析 | `pkg/analyzer/golang/` | 新增 CFG 提取器，修改 analyzer 支持動態配置 |
| Job 模型 | `internal/models/job.go` | 新增 Options JSON 字段 |
| API | `pkg/api/job/dto.go` | CreateJobRequest 新增 algorithm/filter 字段 |
| API | `pkg/api/graph/` | 新增函數 CFG 查詢接口 |
| Worker | `pkg/worker/worker.go` | 讀取 Job options 配置分析器 |
| Neo4j | `pkg/graph/neo4j/writer.go` | 新增 BasicBlock label 和 CFG 邊類型映射 |
| 前端 API | `web/app/src/lib/api.ts` | 新增 algorithm/filter 參數和 CFG 查詢 |
| 前端 UI | `web/app/src/app/(dashboard)/projects/[id]/page.tsx` | 分析選項 UI |
| 前端 UI | `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx` | CFG 可視化 |

## 約束條件

- Job Options 需要持久化到 PostgreSQL，使用 JSON 字段避免 schema migration
- CFG 數據量可能很大（每個函數多個 BasicBlock），需要按需查詢而非全量加載
- 前端 CFG 視圖應為函數級別的子圖，不混入全局知識圖谱

## 風險點

- Job Options JSON 字段的向後兼容（舊 Job 無 options，需默認值處理）
- CFG 節點量可能很大，需要在 IR 轉換時控制粒度
- Worker 目前使用全局單一 Analyzer 實例，需要支持按 Job 配置動態調整

## 驗收標準

1. 前端分析觸發時可選擇算法（cha/rta/static/vta）和是否過濾標準庫
2. 選擇 VTA 後實際使用 VTA 算法分析（通過 Neo4j 數據驗證）
3. API `GET /projects/:id/graph/cfg?function_id=xxx` 返回指定函數的 CFG
4. 前端點擊函數/方法節點可查看其 CFG
5. CFG 顯示基本塊、條件分支（true/false）、循環回邊
6. 全部編譯通過，核心邏輯有單元測試
