# 04 验证记录

## 计划执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build -o /tmp/code-scalpel-server-check ./cmd/server`
- `git diff --check`
- `rg` 检查 patch envelope metadata 调用点
- 后端重建与 API health
- 真实 Chromium `/workbench/doc` 冒烟

## 实际结果

| 验证项 | 命令/方式 | 结果 |
| --- | --- | --- |
| doccreation 包级测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| 相关后端回归 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| whitespace 检查 | `git diff --check` | 通过 |
| server 编译 | `go build -o /tmp/code-scalpel-server-check ./cmd/server` | 通过 |
| 结构检查 | `rg` 检查 `proposalPatchEnvelopeInput` / `proposalPatchMetadata` 调用点 | 通过，metadata 字段已集中到 `proposalPatchMetadata` |
| 部署重建 | `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server` | 通过，`server` 已重建并重启 |
| API health | `curl -fsS http://localhost:8080/health` 与 `curl -fsS http://192.168.67.3:8080/health` | 通过，均返回 healthy |
| 容器状态 | `docker compose -f deployments/docker-compose.yml ps server decompiler frontend` | 通过，`server` / `decompiler` healthy，`frontend` 运行中 |
| 浏览器症状级冒烟 | `node .agents/skills/frontend-verify/verify.cjs errors /workbench/doc` | 通过，`CONSOLE_ERRORS: 0` |

## 关键观察

- `proposalPatchEnvelopeInput` 的 metadata 字段簇已从平铺字段收拢为 `metadata proposalPatchMetadata`。
- `buildProposalPatchEnvelope` 的 patch metadata 写入集中到 `proposalPatchMetadata.patchFields`，conflict / ready 路径仍由 envelope Module 处理。
- 测试继续覆盖 ready metadata、agent session、template metadata 与 conflict preview/status。
- 本轮没有外部 HTTP Interface、DTO、数据库 schema 或前端代码改动。

## 未处理告警

- 本切片不处理前端 Node engine、npm audit、Next lint warning。
- 本切片不执行任何仓库删除、`.git` 删除、远端仓库删除或清仓式 Git 清理命令。
