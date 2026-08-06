# 01 需求分析

## 背景

Doc Workbench 的 Proposal 接受链路已经逐步把 patch envelope、Revision context、Revision body snapshot、Revision mode 等重复字段组合收成更深的包内 Module。当前剩余一处明显浅 Interface：Proposal lifecycle 里 applied / rejected / conflicted 三种终态由多个函数直接操作裸 `status` 字符串，其中 applied 还必须同时写入 `applied_revision_id`。

这让调用方和维护者需要记住「应用 Proposal 后，Proposal 必须同时进入 applied 且指向新 Revision」这一组合约束，Locality 不够。

## 目标

- 新增包内私有 `proposalFinalization` Module，集中表达 Proposal 离开 pending 后的终态规则。
- 将 applied / rejected / conflicted 的 status 写入和 `applied_revision_id` 写入集中到同一处 Implementation。
- 保持现有对外行为、HTTP Interface、DTO、数据库 schema 和事务边界不变。
- 补充最小测试，证明 applied finalization 会同时更新内存对象与持久化状态。
- 严格遵守用户新增纪律：不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端或清仓式 Git 清理命令。

## 非目标

- 不新增 Proposal partial apply。
- 不修改 `document_change_proposals` schema。
- 不改变 `RejectProposal`、`ApplyProposal`、自动应用 Proposal 的外部返回语义。
- 不处理 npm audit、Node engine warning 或前端依赖告警。
- 不进行大范围 doccreation 重排。

## 用户故事

- 作为维护者，我希望 Proposal finalization 的状态组合规则集中在一个 Module 内，避免以后新增 Proposal 终态时漏写 `applied_revision_id` 或误改 status。
- 作为调用方，我希望只表达「这个 Proposal 被应用 / 拒绝 / 冲突」，不需要知道底层字段组合。
- 作为验证者，我希望能通过现有 Proposal apply / reject / conflict 测试确认行为保持，并通过新增单测确认 finalization 规则本身。

## 输入输出

- 输入：当前 `pkg/api/doccreation/proposal_lifecycle.go`、Proposal apply / reject / conflict 调用链与测试。
- 输出：一个包内私有 `proposalFinalization` Module、调用点迁移、最小测试和任务文档。

## 影响范围

- `pkg/api/doccreation/proposal_lifecycle.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`
- `CONTEXT.md` 如需补充 Proposal finalization 领域词。
- `agentic/tasks/202606251418-doccreation-proposal-finalization/`

## 约束

- 不改公开 Interface。
- 不改数据库结构。
- 不引入只有一个 Adapter 的新外部 seam。
- 不执行任何仓库删除或清理类命令。
- Commit message 的 `task:` 必须与目录名一致。

## 风险

- GORM `Updates` 行为若处理 `applied_revision_id` 不一致，可能影响 applied Proposal 的落库结果。
- conflicted 当前对已 conflicted Proposal 是幂等 no-op，必须保持。
- rejected / applied 当前不额外清空 `applied_revision_id`，本轮也不得改变。

## 验收标准

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build -o /tmp/code-scalpel-server-check ./cmd/server` 通过。
- `git diff --check` 通过。
- 真实 `/workbench/doc` Chromium console 冒烟通过。
- 提交并推送成功；工作区最终干净。
