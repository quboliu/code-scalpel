# 验证记录

## 待执行

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`

## 实际结果

- `rg` 检查：生产 Revision 构造点均通过 `documentRevisionWithDefaults`，重复默认字段从 caller 中移除。
- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。

## 覆盖说明

- 新增 `TestDocumentRevisionWithDefaultsFillsEmptyFields`，验证空 `PatchJSON`、`SourceProjectIDs`、`DiagramUsages`、`ApplyMode` 会被填默认值。
- 新增 `TestDocumentRevisionWithDefaultsKeepsExplicitFields`，验证 Proposal/Restore/Fork 这类显式 source、diagram、auto apply 字段不会被覆盖。
- 既有手动编辑、DLP、Restore、Proposal apply 测试继续通过。

## 未执行项

- 未做浏览器冒烟。本轮只改后端内部 helper 和 Go 单测；推送后如继续要求最新运行栈证据，再重建 server 并轻量复验。
