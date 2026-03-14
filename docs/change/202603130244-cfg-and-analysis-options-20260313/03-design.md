# 方案設計：CFG 提取 + 分析選項全棧暴露

## 一、分析選項全棧暴露

### 數據流設計

```
前端 UI（算法下拉 + stdlib 開關）
  → api.jobs.create(projectId, language, force, { algorithm, filterStdlib })
  → POST /api/v1/projects/:id/analyze  body: {language, force, options: {algorithm, filter_stdlib}}
  → job/service.go: 寫入 Job.Options JSON 字段
  → Worker: 從 Job.Options 讀取配置 → 構建帶選項的 Analyzer
  → SSAAnalyzer.Analyze() 使用指定算法和過濾
```

### 變更點

1. **`internal/models/job.go`**：新增 `Options string` JSON 字段（GORM type:text）
2. **`pkg/api/job/dto.go`**：CreateJobRequest 新增 `Options *AnalysisOptions`
3. **`pkg/api/job/service.go`**：序列化 options 到 Job.Options
4. **`pkg/analyzer/golang/analyzer.go`**：`SSAAnalyzer` 新增 `AnalyzeWithOptions()` 方法，接受 `AnalysisOptions`
5. **`pkg/worker/worker.go`**：`executeJob()` 中解析 Job.Options，調用 `AnalyzeWithOptions()`
6. **`web/app/src/lib/api.ts`**：`jobs.create` 接受 options 參數
7. **`web/app/src/app/(dashboard)/projects/[id]/page.tsx`**：新增選項 UI

### AnalysisOptions 結構

```go
type AnalysisOptions struct {
    Algorithm     string `json:"algorithm,omitempty"`      // cha, rta, static, vta
    FilterStdlib  bool   `json:"filter_stdlib,omitempty"`
}
```

## 二、CFG 提取

### IR 擴展

```protobuf
// 新增節點類型
NODE_TYPE_BASIC_BLOCK = 14;

// 新增邊類型
EDGE_TYPE_CFG_NEXT = 14;        // 無條件後繼
EDGE_TYPE_CFG_TRUE_BRANCH = 15; // 條件為 true 的分支
EDGE_TYPE_CFG_FALSE_BRANCH = 16;// 條件為 false 的分支
```

### CFG 提取器設計

新增文件 `pkg/analyzer/golang/cfg.go`：

```go
type CFGInfo struct {
    FunctionID string        // 所屬函數的 IR ID
    Blocks     []BasicBlockInfo
    Edges      []CFGEdgeInfo
    Complexity int           // 圈複雜度 = edges - nodes + 2
}

type BasicBlockInfo struct {
    Index       int
    Instructions []string   // 指令摘要
    IsEntry     bool
    IsExit      bool
}

type CFGEdgeInfo struct {
    FromBlock  int
    ToBlock    int
    BranchType string // "next", "true", "false"
}
```

遍歷 `ssa.Function.Blocks`，為每個 BasicBlock 創建節點，根據 `Succs` 和最後指令類型決定邊類型。

### IR 轉換

在 `ir_converter.go` 的 `ToIR()` 中，為每個有 CFG 的函數：
- 為每個 BasicBlock 創建 `NODE_TYPE_BASIC_BLOCK` 節點，ID 格式 `bb:{funcID}:{blockIndex}`
- 函數 → 第一個 BasicBlock 用 `CONTAINS` 邊連接
- BasicBlock 之間根據 branch 類型用 CFG 邊連接

### Neo4j 存儲

- `nodeTypeToLabel` 新增 `BasicBlock` label
- `edgeTypeToRelType` 新增 `CFG_NEXT`、`CFG_TRUE`、`CFG_FALSE`

### API 設計

新增 `GET /api/v1/projects/:id/graph/cfg?function_id=xxx`：
- 查詢指定函數的所有 BasicBlock 節點和 CFG 邊
- Cypher: `MATCH (f:Entity {id: $funcId, project_id: $pid})-[:CONTAINS]->(bb:BasicBlock) ...`
- 返回 `{blocks: [...], edges: [...], complexity: N}`

### 前端設計

- 在 graph 頁面，點擊 Function/Method 節點時，右側面板顯示 "View CFG" 按鈕
- 點擊後彈出模態框或子面板，展示 CFG 圖
- CFG 圖用分層佈局（dagre-like），entry 在頂部，exit 在底部
- 條件分支用紅（false）/綠（true）色區分
- 顯示圈複雜度

## 兼容性

- Job.Options 是新增 text 字段，GORM AutoMigrate 自動添加，舊 Job options 為空字符串，Worker 用默認值
- 新 proto 枚舉值向後兼容（新增值不影響舊代碼）
- 前端選項默認為 CHA + 不過濾（與當前行為一致）

## 回滾方案

- 刪除新增代碼即可
- Job.Options 字段保留不影響（空值即默認行為）
- Neo4j 中已寫入的 BasicBlock 節點可通過 Cypher 批量刪除
