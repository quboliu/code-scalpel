# 验证记录：Document Revision handler 文件拆分

## 验证范围

本轮验证覆盖 `pkg/api/doccreation` 中 Revision handler 的文件归属迁移，以及相关 API / agent 包编译测试。由于本切片只移动同包内 handler 方法，没有改路由注册、HTTP 状态码、JSON contract、service Implementation、Draft 兼容别名或 Revision 业务流程，因此不需要数据库迁移或前端冒烟。

## 实际执行

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 格式化 | `gofmt -w pkg/api/doccreation/handler_documents.go pkg/api/doccreation/handler_revisions.go` | 通过 |
| 符号分布 | `rg -n "ListDraftRevisions|ListRevisions|RecoverDraft|ForkDraft|PublishDraft" pkg/api/doccreation/handler*.go` | 通过，Revision handler 定义集中到 `handler_revisions.go`，`PublishDraft` 保留在 `handler_documents.go` |
| 单包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| 相关包测试 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| 构建 | `go build ./cmd/server` | 通过 |
| Diff 检查 | `rm -f server && git diff --check` | 通过 |

## 结论

Revision handler 已从 Document handler 文件迁移到独立 Module，所有 HTTP Interface 和 service 调用保持不变。验证未发现行为回归。
