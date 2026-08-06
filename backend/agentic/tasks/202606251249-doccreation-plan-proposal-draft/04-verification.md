# 04 验证记录

## 执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`
- `rg` 检查 flow 调整结果
- `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server`
- `curl` 检查 API health
- `frontend-verify` 真实 Chromium 冒烟 `/workbench/doc`

## 实际结果

- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。
- `rg` 检查结果：`generatePlanWithDB` 不再直接调用 `preparePlanGenerationContextWithDB`、`preparePlanTargetDocumentWithDB` 和 `buildDocumentChangeProposal`；这些细节已收拢到 `preparePlanProposalDraftWithDB`。
- `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server`：通过；compose 同时重建并重启 `decompiler` 依赖。
- API health：`http://localhost:8080/health` 和 `http://192.168.67.3:8080/health` 返回 healthy；Docker healthcheck 显示 `server` healthy。
- 浏览器冒烟：真实 Chromium 访问 `http://192.168.67.3:3000/workbench/doc`，`CONSOLE_ERRORS: 0`。

## 未处理告警

- 本切片不处理前端 Node engine、npm audit、Next lint warning。
