# 验证记录

## 待执行

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`

## 实际结果

- `go test -count=1 ./pkg/api/doccreation`：首次失败。
  - 新增测试发现 `DocumentRevision.ParentRevisionID` 复用了 `doc.CurrentRevisionID` 指针；后续重读 Document 后，返回对象中的 parent 可能被扫描成新的 current revision。
  - 已在 `writeAppliedProposalRevisionWithDB` 中复制 UUID 值，避免 pointer alias。
- `go test -count=1 ./pkg/api/doccreation`：修复后通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。

## 覆盖说明

- 新增 `TestApplyProposalPersistsAppliedRevisionState`。
- 覆盖成功应用 Proposal 后的 Revision parent、proposal id、change kind、apply mode。
- 覆盖 Document 的 `current_revision_id`、markdown、word count。
- 覆盖 Proposal 的 `status=applied` 与 `applied_revision_id`。

## 未执行项

- 未做浏览器冒烟。本轮只改后端内部写入 Module；上一任务已经对最新主栈做过浏览器冒烟。本轮提交后如继续改到前端或部署相关路径，再重新部署验证。
