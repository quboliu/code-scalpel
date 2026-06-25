# 04 验证记录

## 执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`
- `rg` 检查 Proposal preview source 规则迁移结果

## 实际结果

- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。
- `rg` 检查结果：`doc_creation_rule_based` / `doc_creation_agent` / `stripDocAgentConversationalPreamble` 的 preview source 选择规则集中到 `proposal_preview_source.go`；`proposal_build.go` 只消费 `proposalPreviewSource` 结果并写 patch metadata。
- 运行态重部署：按当前 HEAD 重建并重启 `server`；compose 依赖关系同步重建 `decompiler`。
- Compose 状态：`server`、`frontend`、`hocuspocus`、`decompiler`、`plantuml-server`、`d2-renderer`、`mermaid-renderer` 均启动；`server` 与 `decompiler` 为 healthy。
- API health：`{"service":"code-scalpel-api","status":"healthy"}`。
- 前端 HTTP：`http://localhost:3000` 返回 `HTTP/1.1 200 OK`。
- Puppeteer 浏览器冒烟：`/`、`/workbench/doc`、`/workbench/draw`、`/doc-collections`、`/codesets/new` 均可打开并截图，`CONSOLE_ERRORS: 0`。
- 截图抽查：
  - `/tmp/code-scalpel-preview-source-workbench-doc.png`
  - `/tmp/code-scalpel-preview-source-workbench-draw.png`

## 覆盖说明

- 新增 `TestProposalPreviewSourceFallsBackWithoutAgentSession`，直接覆盖无有效 agent session 时仍走规则 fallback。
- 新增 `TestProposalPreviewSourceKeepsReplaceRangeAgentPreviewUnstripped`，直接覆盖 `replace_range` 不剥离 agent preview 的约束。
- 既有 `TestGeneratePlanUsesDocAgentRunnerResult` 继续覆盖 agent preview、session metadata、`generated_by` 和 trace persistence。
- 既有 `TestGeneratePlanStripsDocAgentConversationalPreamble` 继续覆盖非 `replace_range` 的前言剥离行为。
- 重部署和浏览器冒烟确认当前运行态已加载本轮后端重构后的 `server` 镜像，核心页面仍可渲染。

## 未处理告警

- 本切片没有运行前端构建，因此没有新增或处理 Node engine、npm audit、Next lint warning。
- 本切片不改前端、部署配置或数据库 schema；浏览器冒烟只验证核心页面无 console error，不覆盖完整 Proposal 生成业务流。
