# 04 验证记录

## 计划执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build -o /tmp/code-scalpel-server-check ./cmd/server`
- `git diff --check`
- `rg` 检查 preview/materialize 调用点
- 后端重建与 API health
- 真实 Chromium `/workbench/doc` 冒烟

## 实际结果

- `gofmt -w pkg/api/doccreation/agent_request.go pkg/api/doccreation/plan_proposal_draft.go pkg/api/doccreation/plan_target_document.go pkg/api/doccreation/agent_request_test.go && go test -count=1 ./pkg/api/doccreation`：通过。
- `rg` 检查 `previewPlanTargetDocumentWithDB`、`materializePlanTargetDocumentWithDB`、`preparePlanTargetDocumentWithDB`、`prepareDocAgentRequestDocumentWithDB`：通过，旧 prepare 调用点已移除，agent request 使用 preview Interface，Proposal draft 使用 materialize Interface。
- `go test -count=1 ./pkg/api/doccreation && go test -count=1 ./pkg/api/... ./pkg/agent/... && git diff --check && go build -o /tmp/code-scalpel-server-check ./cmd/server`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server`：通过，按当前工作树重建并重启 `server`，同时重建并重启 `decompiler`。
- `sleep 10 && docker compose -f deployments/docker-compose.yml ps server decompiler frontend && curl -fsS http://localhost:8080/health && curl -fsS http://192.168.67.3:8080/health`：通过，`server`、`decompiler`、`frontend` 运行中，API health 返回 `healthy`。
- `node .agents/skills/frontend-verify/verify.cjs errors /workbench/doc`：通过，真实 Chromium 访问 `http://192.168.67.3:3000/workbench/doc`，`CONSOLE_ERRORS: 0`。

## 未处理告警

- 本切片不处理前端 Node engine、npm audit、Next lint warning。
- 本切片不执行任何仓库删除、`.git` 删除、远端仓库删除或清仓式 Git 清理命令。
