# 現狀分析：調用圖增強（階段一）

## 當前功能實現位置

| 文件 | 職責 |
|------|------|
| `pkg/analyzer/golang/callgraph.go` | 調用圖構建，支持 CHA/RTA/Static 三種算法 |
| `pkg/analyzer/golang/collector.go` | 從 `callgraph.Graph` 採集節點和邊，轉為 `CallGraphInfo` |
| `pkg/analyzer/golang/ir_converter.go` | 將 `AnalysisResult` 轉為統一 IR 格式 |
| `pkg/analyzer/golang/analyzer.go` | `SSAAnalyzer` 主入口，串接加載→SSA→調用圖→採集→IR |
| `cmd/cli/legacy_analysis.go` | CLI 入口，`-algorithm` 參數支持 cha/rta/static |

## 關鍵代碼路徑

```
SSAAnalyzer.Analyze()
  → LoadPackages()
  → BuildSSA()
  → BuildCallGraph(prog, algorithm)    // callgraph.go:21
  → NewCollector(pkgs, prog, cg)       // collector.go:96
  → collector.Collect()                // collector.go:114
  → ToIR(result, version)              // ir_converter.go:14
```

## 已知問題

### 1. `parseLocation()` 未解析行列號（ir_converter.go:261-269）

```go
func parseLocation(pos string) *irv1.Location {
    if pos == "" {
        return nil
    }
    return &irv1.Location{
        FilePath:  pos,    // 整個 "file.go:10:5" 塞進 FilePath
        StartLine: 0,      // 永遠是 0
    }
}
```

Go 的 `token.Position.String()` 返回格式為 `file.go:line:column`，當前實現將整個字符串當作文件路徑，行列號永遠為 0。

### 2. 缺少 VTA 算法

`callgraph.go` 的 `BuildCallGraph` 只有 CHA/RTA/Static 三個分支。VTA（`golang.org/x/tools/go/callgraph/vta`）是目前精度最高且性能可接受的算法，已包含在項目依賴的 `golang.org/x/tools v0.41.0` 中但未使用。

VTA 的 API 簽名為：
```go
func vta.CallGraph(funcs map[*ssa.Function]bool, initial *callgraph.Graph) *callgraph.Graph
```
需要先構建初始調用圖（通常用 CHA），再用 VTA 精化。

### 3. 無調用圖過濾能力

`collectCallGraphInfo()` 遍歷所有 `cg.Nodes` 無條件採集，包含大量標準庫函數（`runtime.*`、`fmt.*`、`sync.*` 等），導致：
- 調用圖節點數過多（可達數萬）
- Neo4j 寫入量大
- 前端可視化噪音嚴重

### 4. Collector 邊的位置信息

`collector.go:297` 中 `edge.Pos()` 已經用 `c.fset.Position()` 轉為字符串，這部分的位置信息是正確的（包含行列號）。問題只在 `ir_converter.go` 的 `parseLocation()` 沒有正確解析這個字符串。

## 與本次需求相關的模組

- `pkg/analyzer/golang/` — 核心改動區域
- `cmd/cli/legacy_analysis.go` — CLI 算法選項擴展
- `proto/ir/v1/analysis.proto` — IR 定義（本次無需修改，`Location` 已有完整字段）
- `pkg/worker/` — Worker 使用 `SSAAnalyzer` 接口，算法由 `analyzer.go` 默認 CHA，本次不改變 Worker 行為

## 可能受影響的上下游

- **下游 Neo4j 寫入**：位置修復後，節點的 `start_line`/`start_column` 將從 0 變為實際值，前端顯示會改善
- **下游前端**：無需改動，前端已支持顯示位置信息
- **下游導出器**：各 exporter 使用 `AnalysisResult` 或 IR，無需改動
