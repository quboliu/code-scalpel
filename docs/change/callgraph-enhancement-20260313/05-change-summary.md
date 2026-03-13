# 修改說明：調用圖增強（階段一）

## 改了什麼

1. **新增 VTA（Variable Type Analysis）調用圖算法** — 目前精度最高的靜態調用圖算法
2. **修復 `parseLocation()` 行列號解析** — 從 `"file.go:10:5"` 正確提取文件路徑、行號、列號
3. **新增調用圖標準庫過濾** — 通過 `CollectorOption` 函數式選項按包路徑前綴過濾噪音

## 為什麼這麼改

- VTA：報告指出當前 70% 完成度的主要短板之一是缺少高精度算法
- 位置解析：這是一個明確的 bug，導致 IR 中所有節點的行列號永遠為 0
- 過濾：調用圖包含大量標準庫節點（佔 70%+），前端可視化噪音嚴重

## 改動了哪些文件

| 文件 | 改動類型 | 說明 |
|------|---------|------|
| `pkg/analyzer/golang/callgraph.go` | 修改 | 新增 `AlgorithmVTA` 常量和 VTA 構建邏輯 |
| `pkg/analyzer/golang/ir_converter.go` | 修改 | 重寫 `parseLocation()`，新增 `strconv` 導入 |
| `pkg/analyzer/golang/collector.go` | 修改 | 新增 `CollectorOption`、`WithFilterPrefixes`、`StdlibPrefixes`、`shouldFilterPkg`；在節點/邊採集中應用過濾 |
| `cmd/cli/legacy_analysis.go` | 修改 | 新增 `vta` 算法選項和 `-filter-stdlib` flag |
| `pkg/analyzer/golang/ir_converter_test.go` | 新增 | `parseLocation()` 單元測試（6 用例） |
| `pkg/analyzer/golang/collector_test.go` | 新增 | `shouldFilterPkg()` 單元測試（6 用例） |

## 配置/接口變更

- **新增常量**：`AlgorithmVTA CallGraphAlgorithm = "vta"`
- **新增類型**：`CollectorOption func(*Collector)`
- **新增函數**：`WithFilterPrefixes([]string) CollectorOption`
- **新增變量**：`StdlibPrefixes []string`
- **`NewCollector` 簽名變更**：新增可選參數 `opts ...CollectorOption`（向後兼容）
- **CLI 新增 flag**：`-filter-stdlib`、`-algorithm` 新增 `vta` 選項

## 是否需要回滾預案

不需要。所有變更向後兼容，默認行為不變（CHA 算法、無過濾）。回滾只需 git revert 即可。

## 已知限制

- VTA 在大型項目上比 CHA 慢（需先構建 CHA 再精化）
- Worker（`pkg/worker/`）默認仍使用 CHA 算法，VTA 暫時只通過 CLI 可用
- 標準庫過濾是基於包路徑前綴的簡單匹配，不區分同名的第三方包（實際影響極低）
