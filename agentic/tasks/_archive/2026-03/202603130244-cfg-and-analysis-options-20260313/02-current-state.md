# 現狀分析：CFG 提取 + 分析選項全棧暴露

## 分析選項的數據流（當前）

```
前端: api.jobs.create(projectId, language, force)
  → POST /api/v1/projects/:id/analyze  body: {language, force}
  → job/handler.go: Create() → service.Create()
  → 寫入 PostgreSQL jobs 表 (只有 language, commit_hash)
  → Worker 從 queue 取 job → w.analyzer.Analyze(ctx, tempDir)
  → analyzer 固定使用 CHA 算法、無過濾
```

**問題**：CreateJobRequest 只有 `language` 和 `force` 兩個字段，Job 模型無 options 字段，算法和過濾配置無處傳遞。

## SSA 與 CFG 的關係（當前）

項目已在 `ssa_builder.go` 中構建了完整的 SSA，`ssa.Program` 包含所有函數的 SSA 表示。每個 `ssa.Function` 已有 `Blocks []*BasicBlock` 字段，其中：
- `BasicBlock.Index` — 塊編號
- `BasicBlock.Instrs` — 指令列表
- `BasicBlock.Succs` — 後繼塊
- `BasicBlock.Preds` — 前驅塊
- 最後一條指令如果是 `*ssa.If`，`Succs[0]` 是 true 分支，`Succs[1]` 是 false 分支

**問題**：完全沒有代碼提取或轉換這些信息。

## IR proto 當前定義

- NodeType 最大值 = 13 (NODE_TYPE_PARAMETER)
- EdgeType 最大值 = 13 (EDGE_TYPE_INSTANTIATES)
- 無 BasicBlock 節點類型，無 CFG 邊類型

## Neo4j writer

`nodeTypeToLabel()` 和 `edgeTypeToRelType()` 是靜態 switch，需要為新類型增加 case。

## 前端分析觸發 UI

`projects/[id]/page.tsx` 的 "Run Analysis" 按鈕直接調用 `api.jobs.create(projectId, project.language, force)`，無任何選項 UI。

## 前端圖形頁面

`projects/[id]/graph/page.tsx` 使用 Canvas 手繪圖形可視化。已有 NODE_TYPE_STYLES 和 EDGE_TYPE_STYLES 映射，新增類型只需加映射即可。

## Worker 架構

Worker 持有單一 `Analyzer` 實例（通過 `Config.Analyzer` 注入），當前無法按 Job 動態配置。需要改為讓 Analyzer 接受運行時選項，或在 Worker 中根據 Job options 構建臨時 Analyzer。
