# 验证记录

## 待执行

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`

## 实际结果

- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。

## 覆盖说明

- 新增 `TestGeneratePlanAutoAppliesGeneratedProposal`，覆盖 auto apply 生成路径。
- 测试断言 Proposal 已从 pending 变为 applied、`applied_revision_id` 已写入、返回的 current Revision 是自动应用产生的 Revision、Document 当前 Revision 指向该 Revision、trace event 已持久化。
- 既有 confirm 生成、Plan context、Doc Agent runner、preamble strip 测试继续通过。

## 未执行项

- 未做浏览器冒烟。本轮只改后端内部 Module 和 Go 单测，不涉及前端渲染或运行时部署。
