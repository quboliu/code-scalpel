# 验证记录

## 验证范围

本次验证覆盖 `CreateDocument` 公开入口复用 `createDocumentInTx` 后的创建行为、initial Revision 行为、`current_revision_id` 行为，以及 Plan generation 继续调用同一 helper 的编译回归。

## 实际执行

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 格式化 | `gofmt -w pkg/api/doccreation/documents.go pkg/api/doccreation/service_documents_test.go` | 通过 |
| 定位检查 | `rg -n "func \\(s \\*Service\\) CreateDocument|func \\(s \\*Service\\) createDocumentInTx|TestCreateDocumentCreatesInitialRevision|createDocumentInTx\\(" pkg/api/doccreation` | 通过；`CreateDocument` 与 Plan generation 均调用 `createDocumentInTx` |
| 包测试 | `go test -count=1 ./pkg/api/doccreation` | 初次失败，原因是测试中把字符串直接赋给 `json.RawMessage`；修正为零值 content 后通过 |
| API / agent 回归 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| server 构建 | `go build ./cmd/server` | 通过 |
| 构建产物清理与空白检查 | `rm -f server && git diff --check` | 通过 |

## 验证结论

`CreateDocument` 已收敛到复用 `createDocumentInTx`。新增测试覆盖默认标题、initial Revision、`current_revision_id` 和 Bucket collection 关联。验证显示公开 Interface、事务成功后摘要触发和现有回归均保持正常。
