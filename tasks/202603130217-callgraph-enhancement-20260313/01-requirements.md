# 需求分析：調用圖增強（階段一）

## 需求背景

根據 `docs/insights/go-graph-analysis-capability-report.md` 的評估，當前調用圖實現完成度約 70%，存在三個明確短板：
1. 缺少精度最高的 VTA（Variable Type Analysis）算法
2. `parseLocation()` 未正確解析行列號，導致 IR 中的位置信息丟失
3. 調用圖包含大量標準庫噪音，無法按包路徑過濾

## 目標

- 集成 VTA 調用圖算法，提供最高精度的靜態調用圖選項
- 修復位置解析，確保 IR 節點和邊的 `Location` 包含正確的行號、列號
- 支持調用圖按包路徑前綴過濾，減少標準庫等噪音

## 非目標

- 不涉及 CFG、數據流等其他圖類型
- 不涉及前端可視化變更
- 不涉及指針分析（pointer analysis）集成——VTA 已提供足夠精度且性能更優

## 輸入輸出

- **輸入**：Go 源碼項目目錄
- **輸出**：包含 VTA 算法選項、正確位置信息、可過濾的調用圖 IR

## 影響範圍

| 模組 | 影響 |
|------|------|
| `pkg/analyzer/golang/callgraph.go` | 新增 VTA 算法分支 |
| `pkg/analyzer/golang/ir_converter.go` | 修復 `parseLocation()` |
| `pkg/analyzer/golang/collector.go` | 新增過濾邏輯 |
| `pkg/analyzer/golang/analyzer.go` | 新增過濾配置 |
| `cmd/cli/legacy_analysis.go` | CLI 新增 `vta` 算法選項 |
| `go.mod` | VTA 包已包含在 `golang.org/x/tools` 中，無需新增依賴 |

## 約束條件

- VTA 與 RTA 類似需要入口函數（main/init），需復用 `findMainPackages()` 邏輯
- `golang.org/x/tools v0.41.0` 已包含 `go/callgraph/vta` 包，無需升級依賴
- 過濾功能應在 Collector 層實現，不影響上游 callgraph 構建

## 風險點

- VTA 在大型項目上可能比 CHA 慢，需在文檔中說明
- 過濾邏輯不當可能導致調用圖邊斷裂（caller 被過濾但 callee 保留）

## 驗收標準

1. `BuildCallGraph(prog, AlgorithmVTA)` 可正確構建調用圖
2. CLI 支持 `-algorithm vta` 參數
3. `parseLocation("file.go:10:5")` 返回 `Location{FilePath: "file.go", StartLine: 10, StartColumn: 5}`
4. Collector 支持 `FilterPrefixes` 配置，過濾指定包路徑前綴的節點和邊
5. 編譯通過，核心邏輯有單元測試
