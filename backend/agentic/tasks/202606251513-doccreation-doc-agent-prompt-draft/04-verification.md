# 04 验证记录

## 计划执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build -o /tmp/code-scalpel-server-check ./cmd/server`
- `git diff --check`
- 结构检查：`docAgentInput` 不再直接在多个分支修改 raw map 的 `goal` / `instructions`
- 后端重建与 API health
- 真实 Chromium `/workbench/doc` 冒烟

## 实际结果

- `gofmt -w pkg/api/doccreation/agent_input.go pkg/api/doccreation/agent_request_test.go`：通过。
- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `git diff --check`：通过。
- `go build -o /tmp/code-scalpel-server-check ./cmd/server`：通过。
- 结构检查：`docAgentInput` 现在通过 `docAgentPromptDraft` 叠加 prompt，并只在 `applyTo` 一处写 `input["goal"]` / `input["instructions"]`；测试侧读取 map 做断言不计入生产结构。
- `docker compose -f deployments/docker-compose.yml build server && docker compose -f deployments/docker-compose.yml up -d --no-deps --force-recreate server`：通过，仅构建并重启 server。
- `curl -fsS http://localhost:8080/health`：通过，返回 `{"service":"code-scalpel-api","status":"healthy"}`。
- `curl -fsS http://192.168.67.3:8080/health`：通过，返回 `{"service":"code-scalpel-api","status":"healthy"}`。
- `node .agents/skills/frontend-verify/verify.cjs errors /workbench/doc`：通过，`CONSOLE_ERRORS: 0`。

## 未处理告警

- npm audit 与 Node engine warning 按既定决策暂不处理。
- 本任务不执行任何仓库删除、删卷或清理类命令。
