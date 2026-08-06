# 04 验证记录

## 计划执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build -o /tmp/code-scalpel-server-check ./cmd/server`
- `git diff --check`
- `rg` 检查 Proposal application 收拢结果
- 后端重建和 API health 检查
- 真实 Chromium 冒烟 `/workbench/doc`

## 实际结果

- `gofmt -w pkg/api/doccreation/proposal_apply.go pkg/api/doccreation/proposal_revision_write.go && go test -count=1 ./pkg/api/doccreation`：通过。
- `rg` 检查 `pendingProposalApplication`、`preparePendingProposalApplicationWithDB`、`applyPendingProposalWithTx`、`appliedProposalRevisionWriteInput`：通过，Proposal application 的读取、状态校验、Document 读取、Revision 冲突校验、Markdown patch 和空内容校验已集中到 `preparePendingProposalApplicationWithDB`；Revision 写入 Module 只消费已准备好的 application。
- `go test -count=1 ./pkg/api/... ./pkg/agent/... && git diff --check && go build -o /tmp/code-scalpel-server-check ./cmd/server`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server`：通过，当前工作树已重建并重启后端服务，同时重建并重启 `decompiler`。
- `sleep 10 && docker compose -f deployments/docker-compose.yml ps server decompiler frontend && curl -fsS http://localhost:8080/health && curl -fsS http://192.168.67.3:8080/health`：通过，`server`、`decompiler`、`frontend` 运行中，API health 返回 `ok`。
- `node .agents/skills/frontend-verify/verify.cjs errors /workbench/doc`：通过，真实 Chromium 访问 `http://192.168.67.3:3000/workbench/doc`，`CONSOLE_ERRORS: 0`。

## 未处理告警

- 本切片不处理前端 Node engine、npm audit、Next lint warning。
- 本切片不执行任何仓库删除、`.git` 删除、远端仓库删除或清仓式 Git 清理命令。
