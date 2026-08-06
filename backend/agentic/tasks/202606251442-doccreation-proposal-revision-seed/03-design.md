# 03 方案设计

## 候选方案

### 方案 A：保留现状，只补注释

- 做法：给 writer 中的 `models.DocumentRevision{}` 加注释说明字段来源。
- 优点：风险低。
- 缺点：不提升 Module Depth，字段组合仍暴露。

### 方案 B：在 `pendingProposalApplication` 上新增 `revisionSeed(createdBy)`

- 做法：
  - 新增 `pendingProposalApplication.revisionSeed(createdBy uuid.UUID) models.DocumentRevision`。
  - writer 改为 `revisionBody.withSnapshots(input.application.revisionSeed(input.userID))`。
  - 补单测覆盖字段映射。
- 优点：最小行为变化，Locality 更好。
- 缺点：`pendingProposalApplication` Interface 多一个方法。

### 方案 C：新增独立 `appliedProposalRevisionDraft` Module

- 做法：把 revision body、seed、context、mode 都收成一个 draft。
- 优点：更完整。
- 缺点：本轮过重，可能把多个概念揉成一个大对象。

## 最终方案

选择方案 B。

这是对既有 `Pending Proposal application` Module 的深化，不新增外部 Seam。writer 保留事务与持久化职责，application 负责提供从 Proposal/Document 派生出来的 Revision seed。

## 实施切片

1. 在 `CONTEXT.md` 增补 `Proposal Revision seed` 领域词。
2. 新增 `pendingProposalApplication.revisionSeed(createdBy)`。
3. 修改 `writeAppliedProposalRevisionWithDB` 使用该方法。
4. 新增单测覆盖 `DocumentID`、`PatchJSON`、`SessionID`、`ProposalID`、`Summary`、`CreatedBy`。
5. 执行后端和浏览器验证。

## 变更点

- `CONTEXT.md`
- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`
- `agentic/tasks/202606251442-doccreation-proposal-revision-seed/*`

## Interface 与数据结构

- 不改变 HTTP Interface。
- 不改变 DTO。
- 不改变数据库 schema。
- 新增 Go 包内私有方法，不暴露到外部包。

## 兼容性

- Revision seed 字段保持不变。
- `ApplyProposal` / `GeneratePlan` 返回保持不变。
- 现有 apply / auto apply / conflict 行为保持。

## 回滚方案

- 回滚本任务 commit 即可恢复 writer 内联 seed。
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
