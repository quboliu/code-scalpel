# 03 方案设计

## 候选方案

### 方案 A：保留三元组，只改变量名

- 做法：把 `appliedProposal/appliedRevision/appliedDoc` 命名统一。
- 优点：风险最小。
- 缺点：不改变 Interface 形状，调用方仍需手动同步三字段。

### 方案 B：新增 `appliedProposalResult` Module

- 做法：
  - 新增包内私有 `appliedProposalResult`，持有 `proposal/revision/doc`。
  - `applyPendingProposalWithTx` 与 `writeAppliedProposalRevisionWithDB` 返回该 Module。
  - `ApplyProposal` 通过 `apiValues()` 转回现有公开返回签名。
  - 自动应用路径通过 `withAppliedProposalResult` 或同类方法同步到 `generatedProposalExecutionResult`。
- 优点：Interface 更小；三字段同步规则集中，提升 Locality。
- 缺点：新增一个小 Module，需要通过方法承载真实行为，避免成为纯 tuple。

### 方案 C：直接改公开 `ApplyProposal` / `GeneratePlan` 返回类型

- 做法：对外也返回结果对象。
- 优点：最彻底。
- 缺点：公开 Interface 变更过大，影响 HTTP handler 和测试，不适合本切片。

## 最终方案

选择方案 B。

`appliedProposalResult` 的外部 Interface 仅在包内使用，不引入新的跨包 Seam。它的 Depth 来自两个行为：

- `apiValues()`：保留 `ApplyProposal` 的现有公开返回。
- `withAppliedProposalResult(result)`：把自动应用结果一次性同步到 `generatedProposalExecutionResult`。

## 实施切片

1. 在 `CONTEXT.md` 增补 `Applied Proposal result` 领域词，说明它是 Proposal apply 成功后的原子结果。
2. 新增 `appliedProposalResult` Module。
3. 修改 `applyPendingProposalWithTx` 与 `writeAppliedProposalRevisionWithDB` 返回 `appliedProposalResult`。
4. 修改 `ApplyProposal` 与 `executeGeneratedProposalWithDB` 调用点。
5. 新增单测覆盖自动应用结果同步方法。
6. 执行后端和浏览器验证。

## 变更点

- `CONTEXT.md`
- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/proposal_execution.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`
- `agentic/tasks/202606251427-doccreation-applied-proposal-result/*`

## Interface 与数据结构

- 不改变 HTTP Interface。
- 不改变 DTO。
- 不改变数据库 schema。
- 新增 Go 包内私有类型，不暴露到外部包。

## 兼容性

- `ApplyProposal` 对外仍返回 `(*DocumentChangeProposal, *DocumentRevision, *Document, error)`。
- `GeneratePlan` 对外仍返回 `(*DocCreationPlan, *Document, *DocumentRevision, *DocumentChangeProposal, error)`。
- 人工 apply 与自动 apply 的数据库状态保持。

## 回滚方案

- 回滚本任务 commit 即可恢复三元组返回。
- 因不改 schema 与公开 Interface，无需数据回滚。

## 验证方案

- `gofmt`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `go build -o /tmp/code-scalpel-server-check ./cmd/server`
- `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server`
- `curl -fsS http://localhost:8080/health`
- `curl -fsS http://192.168.67.3:8080/health`
- `node .agents/skills/frontend-verify/verify.cjs errors /workbench/doc`

## 纪律约束

本任务不得执行任何删除仓库、删除 `.git`、删除 worktree、删除远端、`git reset --hard`、清仓式 Git 清理或删除仓库目录的命令。
