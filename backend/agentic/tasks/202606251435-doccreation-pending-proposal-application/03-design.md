# 03 方案设计

## 候选方案

### 方案 A：只改变量名

- 做法：把 `nextMarkdown` 改名为 `preparedMarkdown`。
- 优点：风险低。
- 缺点：不提升 Module Depth，调用方仍直接读字段。

### 方案 B：深化 `pendingProposalApplication` Module

- 做法：
  - 新增 `newPendingProposalApplication(proposal, doc)`，集中 base revision 校验、patch 应用和空正文拒绝。
  - 保留 `ensurePendingProposal` 在 Document 加载前执行，以保持错误优先级。
  - 新增 `revisionBody()`，让 writer 不再直接读 `nextMarkdown`。
  - 补构造阶段单测。
- 优点：行为稳定，Locality 更好；不改公开 Interface。
- 缺点：仍是包内小 Module，需要避免过度抽象。

### 方案 C：把整个 apply 准备流程拆到新文件和状态机

- 做法：新增独立 state machine 管理 prepare/apply/finalize。
- 优点：边界更完整。
- 缺点：本轮过重，容易扩大行为面。

## 最终方案

选择方案 B。

`pendingProposalApplication` 的 Interface 变为：

- `newPendingProposalApplication(proposal, doc)`：构造一个已经可应用的 pending application。
- `revisionBody()`：给 Revision writer 输出 body。

Implementation 继续使用现有 `sameUUIDPointer`、`applyProposalMarkdownPatch`、`strings.TrimSpace` 规则，保持行为不变。

## 实施切片

1. 在 `CONTEXT.md` 增补 `Pending Proposal application` 领域词。
2. 新增 `newPendingProposalApplication` 与 `revisionBody()`。
3. 迁移 `preparePendingProposalApplicationWithDB`，保留 `ensurePendingProposal` 的执行位置。
4. 迁移 `writeAppliedProposalRevisionWithDB` 通过 `application.revisionBody()` 获取 body。
5. 新增单测覆盖 stale base revision 和空 markdown。
6. 执行后端和浏览器验证。

## 变更点

- `CONTEXT.md`
- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`
- `agentic/tasks/202606251435-doccreation-pending-proposal-application/*`

## Interface 与数据结构

- 不改变 HTTP Interface。
- 不改变 DTO。
- 不改变数据库 schema。
- 新增/调整 Go 包内私有方法，不暴露到外部包。

## 兼容性

- pending 校验仍发生在 Document 加载前。
- base revision 冲突继续返回 `ErrProposalConflict`。
- patch 应用失败和空 markdown 错误保持。
- Revision writer 的输出保持。

## 回滚方案

- 回滚本任务 commit 即可恢复旧函数体。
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
