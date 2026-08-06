# 03 方案设计

## 候选方案

### 方案 A：保留现状，只换行

- 做法：把嵌套表达式拆成多行局部变量。
- 优点：风险最低。
- 缺点：只改善阅读，不提高 Locality；组合顺序仍暴露在 writer。

### 方案 B：新增 `appliedProposalRevisionDraft`

- 做法：
  - 新增包内私有 struct，持有 `documentRevisionBody` 与 seed。
  - `pendingProposalApplication.revisionDraft(createdBy)` 返回 draft。
  - draft 提供 `revisionInput(context, mode)` 与 `documentUpdates()`。
  - writer 改为消费 draft。
- 优点：组合规则集中；writer Interface 更小；行为面不变。
- 缺点：多一个小 Module，需要测试保证它不是 pass-through。

### 方案 C：把 writer 整体收成 transaction object

- 做法：创建更大的 write object，包住 context 查询、create revision、finalization、reload。
- 优点：可能进一步减少 writer 代码。
- 缺点：本轮过大，容易把持久化职责和构造职责揉在一起。

## 最终方案

选择方案 B。

`appliedProposalRevisionDraft` 不跨包暴露，也不新增 Adapter。它的 Depth 来自把「seed + body + mode + context」和 document updates 的同源关系集中起来。

## 实施切片

1. 在 `CONTEXT.md` 增补 `Applied Proposal revision draft` 领域词。
2. 新增 `appliedProposalRevisionDraft`、`revisionDraft(createdBy)`、`revisionInput(context, mode)`、`documentUpdates()`。
3. 修改 `writeAppliedProposalRevisionWithDB` 使用 draft。
4. 新增单测覆盖 draft 组合字段和 document updates。
5. 执行后端和浏览器验证。

## 变更点

- `CONTEXT.md`
- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`
- `agentic/tasks/202606251455-doccreation-applied-proposal-revision-draft/*`

## Interface 与数据结构

- 不改变 HTTP Interface。
- 不改变 DTO。
- 不改变数据库 schema。
- 新增 Go 包内私有类型和方法，不暴露到外部包。

## 兼容性

- Revision seed 字段保持不变。
- Revision body snapshots 和 document updates 保持不变。
- Revision mode 和 context 叠加保持不变。

## 回滚方案

- 回滚本任务 commit 即可恢复 writer 内联组合。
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
