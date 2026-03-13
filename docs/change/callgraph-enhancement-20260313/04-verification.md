# 驗證說明：調用圖增強（階段一）

## 構建驗證

```
$ go build ./...
# 成功，無錯誤
```

## 單元測試

```
$ go test ./pkg/analyzer/golang/ -v -run "TestParseLocation|TestShouldFilterPkg"

=== RUN   TestShouldFilterPkg (6/6 通過)
=== RUN   TestParseLocation (6/6 通過)

PASS
ok  github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang  0.002s
```

### TestParseLocation 測試用例
- 空字符串返回 nil
- 完整格式 `file.go:10:5` → `{FilePath: "file.go", StartLine: 10, StartColumn: 5}`
- 無列號 `main.go:10` → `{FilePath: "main.go", StartLine: 10}`
- 相對路徑 `pkg/foo/bar.go:100:3` → 正確解析
- 純文件名 `main.go` → `{FilePath: "main.go", StartLine: 0}`
- 邊界值 `a.go:1:1` → 正確解析

### TestShouldFilterPkg 測試用例
- 無前綴時不過濾
- `runtime/internal/atomic` 匹配 `runtime` 前綴
- `fmt` 匹配 stdlib 前綴
- 用戶包 `github.com/user/project/pkg/foo` 不被過濾
- 自定義前綴 `vendor/` 生效
- 空包路徑不被過濾

## VTA 算法冒煙測試

```
$ go run ./cmd/cli -lang go -dir . -pattern ./pkg/analyzer/golang/... -algorithm vta -format text
Call graph built with 17515 nodes
Call Edges: 76154
# 成功，VTA 算法正常工作
```

## 標準庫過濾效果驗證

| 條件 | 調用邊數 |
|------|---------|
| 不過濾 | 76,154 |
| `-filter-stdlib` | 22,810 |

過濾後邊數減少約 70%，效果顯著。

## IR 位置信息驗證

修復前：所有節點 `start_line=0`, `start_column=0`, `file_path` 包含完整位置字符串
修復後：98 個有源碼位置的節點正確解析出行列號

示例輸出：
```json
{"file_path": "/path/to/collector.go", "start_line": 14, "start_column": 6}
```
