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
- 推送后最新 server 重部署：首次 `docker compose ... up -d --build --force-recreate server` 镜像构建成功，但 compose 启动阶段遇到 Docker `No such container` 竞态，导致 server 未运行。
- 恢复命令 `docker compose -f deployments/docker-compose.yml up -d server`：成功，server 重新创建并启动。
- `docker compose -f deployments/docker-compose.yml ps server frontend decompiler`：通过，`server` healthy、`frontend` Up、`decompiler` healthy。
- `curl -fsS http://localhost:8080/health`：通过。
- 轻量 Puppeteer 复验 `/workbench/doc`、`/codesets`、`/codesets/new`：通过，`CONSOLE_ERRORS: 0`。

## 覆盖说明

- 新增 `TestApplyProposalPersistsAppliedRevisionState`。
- 覆盖成功应用 Proposal 后的 Revision parent、proposal id、change kind、apply mode。
- 覆盖 Document 的 `current_revision_id`、markdown、word count。
- 覆盖 Proposal 的 `status=applied` 与 `applied_revision_id`。

## 未执行项

- 未做全量前端重建。本轮最新代码只改后端，已重建 server 并通过真实前端轻量冒烟。
