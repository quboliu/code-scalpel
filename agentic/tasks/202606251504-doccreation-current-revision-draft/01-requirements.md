# 01 需求分析

## 背景

Doc Workbench 的 Revision 写入链路已经有 `createCurrentRevisionWithDB`，用于集中创建 Revision 并推进 Document 的 `current_revision_id`。但该 Module 的 Interface 仍要求 caller 分别传入 `models.DocumentRevision` 和 `documentUpdates`。

这让多个 caller 继续承担一个隐含不变量：Revision snapshots 与 Document markdown/content/word_count updates 必须来自同一个 `documentRevisionBody`。这个规则目前散落在手动编辑、创建 Document、Restore、Fork、DLP apply 和 Proposal apply。

## 目标

- 新增包内私有 `currentRevisionDraft` Module，集中携带待写 Revision input 与 Document updates。
- 让 `createCurrentRevisionWithDB` 只接收一个 draft，避免 caller 直接传两份可能不一致的数据。
- 保持 HTTP Interface、DTO、数据库 schema、Revision 行为和 Document 更新行为不变。
- 迁移当前所有生产 caller。
- 补充单测覆盖 draft 会从同一个 body 派生 snapshots 与 Document updates。
- 严格遵守用户纪律：不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端或清理式重置命令。

## 非目标

- 不改变 Proposal apply 状态机。
- 不改变 `documentRevisionBody` 的 markdown/content 语义。
- 不引入 repository Interface 或新的 Adapter。
- 不处理 npm audit、Node engine warning 或前端依赖告警。

## 用户故事

- 作为维护者，我希望创建当前 Revision 时只传一个 draft，避免 Revision input 和 Document updates 被不同 caller 拼错。
- 作为测试者，我希望通过 draft 的 Interface 测到 snapshots 与 updates 的同源关系，而不是在多个 writer 测试里重复证明。

## 输入输出

- 输入：`createCurrentRevisionWithDB` 的生产 caller 与测试 caller。
- 输出：`currentRevisionDraft` Module、调用点迁移、单测与任务文档。

## 影响范围

- `CONTEXT.md`
- `pkg/api/doccreation/documents_revisions.go`
- `pkg/api/doccreation/documents.go`
- `pkg/api/doccreation/documents_revision_actions.go`
- `pkg/api/doccreation/dlp.go`
- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/documents_revisions_test.go`
- `agentic/tasks/202606251504-doccreation-current-revision-draft/`

## 约束

- 不改公开 Interface。
- 不改数据库 schema。
- 不新增跨包 seam。
- 不执行任何仓库删除、重置清理、删卷或远端删除命令。
- Commit message 的 `task:` 必须与目录名一致。

## 风险

- `documentUpdates` 的 nil / 非 nil 语义必须保持：创建 Document 与 Fork 可以安全用同源 updates 覆盖同值字段。
- DLP 的 markdown-only body 不能错误写入 content。
- Proposal apply 的 context/mode/seed 组合必须保持不变。
- 单测需要同时覆盖 draft 与 `createCurrentRevisionWithDB` 的 current pointer 行为。

## 验收标准

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build -o /tmp/code-scalpel-server-check ./cmd/server` 通过。
- `git diff --check` 通过。
- 真实 Chromium `/workbench/doc` console 冒烟通过。
- 提交并推送成功；工作区最终干净。
