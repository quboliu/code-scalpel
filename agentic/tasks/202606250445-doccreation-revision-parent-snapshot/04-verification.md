# 验证记录

## 待执行

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`

## 实际结果

- `rg -n "ParentRevisionID:\\s*doc\\.CurrentRevisionID" pkg/api/doccreation`：无结果，直接赋值已清除。
- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。

## 覆盖说明

- `TestUpdateDocumentKeepsParentRevisionSnapshot`：覆盖手动编辑后 returned/stored Revision parent 指向原 base Revision。
- `TestRedactDraftDLPApplyCreatesRevision`：补充断言 DLP apply Revision parent 指向原 base Revision。
- `TestRestoreDraftToRevisionKeepsParentRevisionSnapshot`：覆盖 Restore 后 returned/stored Revision parent 指向恢复前的 current Revision。

## 未执行项

- 未做浏览器冒烟。本轮只改后端 Revision parent 快照 helper 和测试，未改前端或部署配置；后续推送后如继续要求最新栈运行证据，再重建 server 并轻量复验。
