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
- 推送后 `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server`：通过，server 镜像重建并启动成功；依赖链同时重建 `decompiler`。
- `docker compose -f deployments/docker-compose.yml ps server frontend decompiler`：通过，`server` healthy、`frontend` Up、`decompiler` healthy。
- `curl -fsS http://localhost:8080/health`：通过。
- `curl -fsSI http://localhost:3000`：通过，HTTP 200。
- 轻量 Puppeteer 复验 `/workbench/doc`、`/codesets`、`/codesets/new`：通过，`CONSOLE_ERRORS: 0`。
- 截图抽查：通过，页面非空且主要布局正常。

## 覆盖说明

- `TestUpdateDocumentKeepsParentRevisionSnapshot`：覆盖手动编辑后 returned/stored Revision parent 指向原 base Revision。
- `TestRedactDraftDLPApplyCreatesRevision`：补充断言 DLP apply Revision parent 指向原 base Revision。
- `TestRestoreDraftToRevisionKeepsParentRevisionSnapshot`：覆盖 Restore 后 returned/stored Revision parent 指向恢复前的 current Revision。

## 未执行项

- 未重建 frontend。本轮只改后端代码，已重建 server 并通过真实前端轻量复验。
