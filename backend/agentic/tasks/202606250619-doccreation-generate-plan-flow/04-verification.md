# 04 验证记录

## 执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`
- `rg` 检查 GeneratePlan 事务内 flow 迁移结果
- `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server frontend hocuspocus decompiler plantuml-server d2-renderer mermaid-renderer`
- `curl` 检查 server health 与 frontend HTTP 入口
- `frontend-verify` 真实 Chromium 冒烟：`/`、`/codesets`、`/workbench/doc`、`/workbench/draw`、`/doc-collections`、`/skills`
- `frontend-verify` 截图：`/workbench/doc`、`/workbench/draw`

## 实际结果

- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。
- `rg` 检查结果：公开 `GeneratePlan` 只在事务闭包里调用 `generatePlanWithDB`；Plan lookup、generation context、target Document、Proposal build 与 Proposal execution 迁移到 `plans_generation_flow.go`。
- targeted compose rebuild/recreate：通过，`server`、`frontend`、`hocuspocus`、`decompiler`、`plantuml-server`、`d2-renderer`、`mermaid-renderer` 均已重建或重启。
- 服务健康：`http://localhost:8080/health` 与 `http://192.168.67.3:8080/health` 返回 healthy；`http://localhost:3000` 与 `http://192.168.67.3:3000` 返回 200。
- 浏览器冒烟：六个页面均 `CONSOLE_ERRORS: 0`。
- 截图检查：`/tmp/code-scalpel-workbench-doc.png` 与 `/tmp/code-scalpel-workbench-draw.png` 非白屏、非登录页，文档工作台与绘图工作台主区域正常渲染。

## 覆盖说明

- 既有 `TestGeneratePlanCreatesTargetDocumentWhenPlanHasNoTarget` 覆盖无 target Plan 创建 Document、initial Revision 和 Plan status。
- 既有 `TestGeneratePlanAutoAppliesGeneratedProposal` 覆盖 auto apply 后返回 applied Revision、更新 Document current revision 和 Proposal applied status。
- 既有 `TestGeneratePlanBuildsProposalWithPlanContext` 覆盖 Plan context、写作范式、图集和 evidence refs。
- 既有 `TestGeneratePlanUsesDocAgentRunnerResult` 覆盖 Doc Agent runner、session metadata 和 trace persistence。

## 告警与未处理项

- 前端镜像构建期间出现既有 Node engine mismatch、npm audit vulnerabilities、Next lint warning。这些告警不由本 Go 重构切片引入，本轮按用户前序决策暂不处理。
- 本切片不改数据库 schema、DTO 或运行配置。
