# 04 验证记录

## 待执行

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`
- `rg` 检查 Proposal 状态更新是否通过 lifecycle helper
- 核心服务重部署
- Puppeteer 浏览器冒烟

## 实际结果

- `gofmt`：通过。
- `go test -count=1 ./pkg/api/doccreation`：通过。
- `rg` 检查：Proposal 状态写入集中在 `proposal_lifecycle.go`；`proposal_apply.go` / `proposal_revision_write.go` 只调用 lifecycle helper。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `git diff --check`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- 核心运行栈重部署：`server`、`frontend`、`hocuspocus`、`decompiler`、`plantuml-server`、`d2-renderer`、`mermaid-renderer` 均重新 build / recreate 并启动成功。
- 后端健康检查：`curl -fsS http://localhost:8080/health` 返回 `{"service":"code-scalpel-api","status":"healthy"}`。
- 前端 HTTP 检查：`curl -fsSI http://localhost:3000` 返回 `HTTP/1.1 200 OK`。
- Puppeteer 浏览器冒烟：真实 Chromium 打开 7 个页面，`CONSOLE_ERRORS: 0`。

## 覆盖说明

- 新增 `proposal_lifecycle.go` 私有 Module，集中处理：
  - `ensurePendingProposal`
  - `markProposalConflictedWithDB`
  - `markProposalRejectedWithDB`
  - `markProposalAppliedWithDB`
- `applyPendingProposalWithTx` 删除 transaction 内会随错误返回回滚的 conflict DB 写入。
- `RejectProposal` 复用 pending guard 和 rejected transition。
- `writeAppliedProposalRevisionWithDB` 复用 applied transition。
- 新增 `TestApplyProposalMarksBaseRevisionConflictAfterTransactionRollback`，验证 base Revision mismatch 时：
  - `ApplyProposal` 返回 `ErrProposalConflict`。
  - Proposal 最终持久化为 `conflicted`。
  - 不产生 Proposal 关联 Revision。
  - Document current Revision 保持在已编辑 Revision。
- 既有 structured patch conflict、legacy preview fallback、Proposal applied state、GeneratePlan auto apply 测试继续通过。
- 浏览器冒烟覆盖：
  - `/`
  - `/workbench/doc`
  - `/workbench/draw`
  - `/doc-collections`
  - `/diagram-sets`
  - `/codesets`
  - `/codesets/new`
- 截图抽看：
  - `/tmp/code-scalpel-proposal-lifecycle-workbench-doc.png`
  - `/tmp/code-scalpel-proposal-lifecycle-workbench-draw.png`
  - `/tmp/code-scalpel-proposal-lifecycle-codesets-new.png`

## 未处理告警

- 前端 Docker build 仍有既有 Node engine / deprecated package / `npm audit` 漏洞告警。
- Next.js build 仍有既有 React Hook dependency、`<img>`、ARIA 等 lint warning。
- GitHub push 阶段预期仍会报告既有 Dependabot 漏洞，本切片不处理依赖安全债。
