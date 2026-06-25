# 03 方案设计

## 候选方案

### 方案 A：保持现状，只统一变量命名

- 做法：把各 caller 的 `revisionBody` / `updates` 命名统一。
- 优点：风险最低。
- 缺点：不提升 Depth；同源关系仍靠 caller 自觉维护。

### 方案 B：新增 `currentRevisionDraft`

- 做法：
  - 新增包内私有 struct，包含 Revision input 与 Document updates。
  - 用 `currentRevisionDraftFromBody(body, revision, extraUpdates)` 从同一个 `documentRevisionBody` 生成 draft。
  - `createCurrentRevisionWithDB` 改为接收 draft。
  - `appliedProposalRevisionDraft` 输出 `currentRevisionDraft`，不再暴露 revision input 与 document updates 两条分离路径给 writer。
- 优点：Interface 更小；同源关系集中；测试面清楚。
- 缺点：需要迁移多个 caller 与测试。

### 方案 C：让 `documentRevisionBody` 直接写数据库

- 做法：把 `createCurrentRevisionWithDB` 行为放进 body 方法。
- 优点：参数更少。
- 缺点：把纯 body 概念和持久化揉在一起，降低 Locality。

## 最终方案

选择方案 B。

`currentRevisionDraft` 是包内私有 Module，不新增 Adapter，不跨包暴露。它的 Interface 表达「这一次要推进 Document 当前 Revision 的完整草稿」，Implementation 负责把同一个 body 派生出的 snapshots 与 updates 绑在一起。

## 实施切片

1. 在 `CONTEXT.md` 增补 `Current Revision draft` 领域词。
2. 在 `documents_revisions.go` 新增 `currentRevisionDraft` 与构造函数。
3. 将 `createCurrentRevisionWithDB` 参数从 `(revision, documentUpdates)` 改为 `(draft)`。
4. 迁移手动编辑、创建 Document、Restore、Fork、DLP apply、Proposal apply。
5. 调整单测，补充 draft 同源覆盖。
6. 执行后端和浏览器验证。

## 变更点

- `CONTEXT.md`
- `pkg/api/doccreation/documents_revisions.go`
- `pkg/api/doccreation/documents.go`
- `pkg/api/doccreation/documents_revision_actions.go`
- `pkg/api/doccreation/dlp.go`
- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/documents_revisions_test.go`
- `agentic/tasks/202606251504-doccreation-current-revision-draft/*`

## Interface 与数据结构

- 不改变 HTTP Interface。
- 不改变 DTO。
- 不改变数据库 schema。
- 改变包内私有函数 `createCurrentRevisionWithDB` 的参数形态。

## 兼容性

- Revision 默认字段保持不变。
- Parent Revision 快照规则保持不变。
- Document markdown/content/word_count/current_revision_id 更新保持不变。
- Proposal apply 的 Revision mode/context/seed 保持不变。
- DLP markdown-only body 保持不写 content。

## 回滚方案

- 回滚本任务 commit 即可恢复 `createCurrentRevisionWithDB(tx, doc, revision, updates)`。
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

本任务不得执行任何删除仓库、删除 `.git`、删除 worktree、删除远端、`git reset --hard`、清仓式 Git 清理、删卷或删除仓库目录的命令。
