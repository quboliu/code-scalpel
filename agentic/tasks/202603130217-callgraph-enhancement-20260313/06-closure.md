# 閉環說明：調用圖增強（階段一）

## 需求是否完成

✅ 完成。三個子目標全部達成：
1. VTA 算法集成
2. 位置解析修復
3. 標準庫過濾支持

## 驗收項是否逐條滿足

| 驗收標準 | 狀態 | 證據 |
|---------|------|------|
| `BuildCallGraph(prog, AlgorithmVTA)` 可正確構建調用圖 | ✅ | CLI 冒煙測試成功，構建 17,515 個節點 |
| CLI 支持 `-algorithm vta` | ✅ | 命令行測試通過 |
| `parseLocation("file.go:10:5")` 返回正確 Location | ✅ | 6 個單元測試全部通過 |
| Collector 支持 FilterPrefixes 過濾 | ✅ | 過濾效果驗證：邊數從 76,154 降至 22,810 |
| 編譯通過 | ✅ | `go build ./...` 無錯誤 |
| 核心邏輯有單元測試 | ✅ | 12 個測試用例全部通過 |

## 驗證證據

- 編譯：`go build ./...` 成功
- 單元測試：`go test ./pkg/analyzer/golang/ -run "TestParseLocation|TestShouldFilterPkg"` 全部 PASS
- 冒煙測試：VTA 算法 + stdlib 過濾 CLI 運行成功
- IR JSON 位置信息：確認 `start_line` 和 `start_column` 正確填充

## 遺留問題

1. Worker 的 SSAAnalyzer 默認仍用 CHA，未暴露算法和過濾配置到 API/Job 參數中 — 需後續任務處理
2. 暫無 VTA 的性能基準測試（大型項目耗時對比）

## 上線建議

可直接發布。所有變更向後兼容，默認行為不變。

## 後續待辦

- 階段二：基於 SSA BasicBlock 的 CFG 提取
- 將算法選擇和過濾配置暴露到 API 層（Job 參數）
- VTA 性能基準測試
