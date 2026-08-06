# 方案設計：調用圖增強（階段一）

## 候選方案對比

### VTA 集成

| 方案 | 說明 | 優缺點 |
|------|------|--------|
| A: 獨立 VTA | 直接用 `vta.CallGraph(allFuncs, nil)` | 簡單但精度低，VTA 需要初始調用圖做精化 |
| B: CHA → VTA 精化 | 先 CHA 生成初始圖，再 VTA 精化 | **推薦**。VTA 文檔推薦此方式，精度最高 |

**選擇方案 B**。

### 過濾實現

| 方案 | 說明 | 優缺點 |
|------|------|--------|
| A: 在 Collector 層過濾 | 採集時跳過指定前綴的包 | 簡單直接，不影響 callgraph 構建 |
| B: 在 IR 轉換層過濾 | 轉 IR 時過濾 | 過晚，Collector 已經做了大量無用工作 |

**選擇方案 A**。

## 最終方案

### 變更點清單

#### 1. `pkg/analyzer/golang/callgraph.go` — 新增 VTA 算法

- 新增 `AlgorithmVTA` 常量
- 在 `BuildCallGraph` 的 switch 中新增 VTA 分支
- VTA 實現：先用 CHA 構建初始圖，收集所有可達函數，再用 `vta.CallGraph` 精化

```go
case AlgorithmVTA:
    initial := cha.CallGraph(prog)
    allFuncs := ssautil.AllFunctions(prog)
    cg = vta.CallGraph(allFuncs, initial)
```

#### 2. `pkg/analyzer/golang/ir_converter.go` — 修復 `parseLocation()`

將 `parseLocation()` 從簡單賦值改為正確解析 `"file.go:10:5"` 格式：
- 從右往左找 `:`，分別提取 column、line、filePath
- 使用 `strconv.Atoi` 轉換行列號
- 處理 Windows 路徑（`C:\foo\bar.go:10:5`）中的冒號

```go
func parseLocation(pos string) *irv1.Location {
    if pos == "" {
        return nil
    }
    // 格式: "filepath:line:column" 或 "filepath:line"
    // 從右往左解析以正確處理路徑中的冒號
    loc := &irv1.Location{}
    if i := strings.LastIndex(pos, ":"); i > 0 {
        if col, err := strconv.Atoi(pos[i+1:]); err == nil {
            loc.StartColumn = int32(col)
            pos = pos[:i]
        }
    }
    if i := strings.LastIndex(pos, ":"); i > 0 {
        if line, err := strconv.Atoi(pos[i+1:]); err == nil {
            loc.StartLine = int32(line)
            pos = pos[:i]
        }
    }
    loc.FilePath = pos
    return loc
}
```

#### 3. `pkg/analyzer/golang/collector.go` — 新增過濾配置

- `Collector` 新增 `filterPrefixes []string` 字段
- `NewCollector` 接受可選的過濾前綴
- `collectCallGraphInfo()` 中，跳過包路徑匹配任一前綴的節點

#### 4. `pkg/analyzer/golang/analyzer.go` — 暴露過濾配置

- `SSAAnalyzer` 新增 `filterStdlib bool` 和 `filterPrefixes []string` 字段
- 默認不過濾（保持向後兼容）

#### 5. `cmd/cli/legacy_analysis.go` — CLI 擴展

- `-algorithm` 幫助文本新增 `vta`
- switch 新增 `case "vta"` 分支
- 新增 `-filter-stdlib` flag

## 接口/數據結構變更

- `CallGraphAlgorithm` 新增 `AlgorithmVTA` 常量（向後兼容，新增值）
- `Collector` 構造函數增加 `opts ...CollectorOption` 可選參數（函數式選項，向後兼容）
- 無 proto 變更
- 無數據庫變更
- 無配置文件變更

## 兼容性影響

- 所有變更向後兼容
- 默認行為不變（CHA 算法、無過濾）
- 現有 CLI 命令不受影響

## 回滾方案

刪除新增代碼即可回滾，無持久化狀態變更。

## 驗證方案

1. 編譯驗證：`go build ./...`
2. 單元測試：`parseLocation()` 測試、VTA 構建測試
3. CLI 冒煙測試：`-algorithm vta` 對示例項目運行
4. 過濾功能驗證：帶 stdlib 過濾與不帶的節點數對比
