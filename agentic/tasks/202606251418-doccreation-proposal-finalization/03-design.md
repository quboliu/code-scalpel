# 03 方案设计

## 候选方案

### 方案 A：保持现状，仅补测试

- 做法：继续保留三个 `markProposal*WithDB` 函数，只补一个 applied 持久化测试。
- 优点：改动最小。
- 缺点：不提升 Module Depth，status 与 `applied_revision_id` 组合规则仍散落在函数体里。

### 方案 B：新增 `proposalFinalization` Module

- 做法：
  - 新增包内私有 `proposalFinalization` struct。
  - 提供 `appliedProposalFinalization(revisionID)`、`rejectedProposalFinalization()`、`conflictedProposalFinalization()`。
  - Module 内部统一生成 DB updates，并同步内存 Proposal 状态。
  - 保留原 `markProposal*WithDB` 作为调用方稳定 Interface，但其 Implementation 委托给 `proposalFinalization`。
- 优点：不改外部行为，提升 Locality；调用方仍稳定，字段组合规则集中。
- 缺点：多一个小 Module，需要避免做成无意义 pass-through。

### 方案 C：把 Proposal lifecycle 做成状态机包

- 做法：引入完整状态机，显式表达 pending -> applied/rejected/conflicted。
- 优点：模型完整。
- 缺点：本轮过重，会扩大 Interface 与测试面，且当前只有一个包内调用环境，不值得独立 seam。

## 最终方案

选择方案 B。

`proposalFinalization` 是包内私有 Module，不新建跨包 Interface，不引入 Adapter。它的 Depth 来自集中处理：

- final status；
- 是否带 `applied_revision_id`；
- conflicted already-finalized no-op；
- GORM updates；
- 内存 `DocumentChangeProposal` 字段同步。

## 实施切片

1. 如有必要，在 `CONTEXT.md` 增补 Proposal finalization 领域词，说明它是 Proposal 离开 pending 的终态，不是 Revision。
2. 在 `proposal_lifecycle.go` 新增 `proposalFinalization` Module。
3. 将 `markProposalAppliedWithDB`、`markProposalRejectedWithDB`、`markProposalConflictedWithDB` 委托到该 Module。
4. 新增单测覆盖 applied finalization 的内存对象字段同步。
5. 跑包级、相关后端回归、build、whitespace 与真实前端冒烟。

## 变更点

- `pkg/api/doccreation/proposal_lifecycle.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`
- `CONTEXT.md`
- `agentic/tasks/202606251418-doccreation-proposal-finalization/*`

## Interface 与数据结构

- 不改变 HTTP Interface。
- 不改变 DTO。
- 不改变数据库 schema。
- 新增 Go 包内私有类型，不暴露到外部包。

## 兼容性

- `conflicted` 已存在幂等 no-op 行为，保持。
- `rejected` 只更新 status，保持。
- `applied` 更新 status 与 `applied_revision_id`，保持。
- Proposal apply / auto apply / reject / conflict 对外返回保持。

## 回滚方案

- 回滚本任务 commit 即可恢复旧 helper Implementation。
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
