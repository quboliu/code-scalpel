# 01 需求分析

## 背景

Doc Workbench 的 Proposal apply 链路已逐步收拢 Proposal finalization、Applied Proposal result、Revision mode、Revision context 等字段组合。当前 `preparePendingProposalApplicationWithDB` 仍直接处理 base revision 校验、markdown patch 应用、空正文拒绝，并把 `nextMarkdown` 裸字段交给 `writeAppliedProposalRevisionWithDB`。

这意味着调用方需要知道 Pending Proposal application 的准备细节：Proposal 必须基于当前 Revision、patch 必须能应用、应用后的 markdown 不能为空。该组合规则应属于 `pendingProposalApplication` Module 的 Implementation。

## 目标

- 新增包内私有构造函数，集中创建 `pendingProposalApplication`。
- 将 base revision 校验、markdown patch 应用、空正文拒绝集中到 `pendingProposalApplication` Module。
- 让 Revision 写入路径通过 Module 方法读取 revision body，而不是直接读裸 `nextMarkdown`。
- 保持人工 apply、自动 apply、冲突标记、错误语义、HTTP Interface、DTO 和数据库 schema 不变。
- 补充最小单测，证明 stale base revision 与空 markdown 会在 application 构造阶段被拒绝。
- 严格遵守用户纪律：不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端或清仓式 Git 清理命令。

## 非目标

- 不改 markdown patch 算法。
- 不改 Proposal partial apply 语义。
- 不改 `ApplyProposal` / `GeneratePlan` 公开返回。
- 不处理 npm audit、Node engine warning 或前端依赖告警。

## 用户故事

- 作为维护者，我希望 Pending Proposal application 的准备规则集中在一个 Module 内，避免未来调用方绕过 base revision 校验或空正文保护。
- 作为调用方，我希望拿到一个已经准备好的 application，并直接交给 Revision writer。
- 作为验证者，我希望现有 apply / conflict 测试继续通过，并能通过单测验证构造阶段的关键拒绝规则。

## 输入输出

- 输入：`proposal_apply.go` 的 `preparePendingProposalApplicationWithDB` 与 `pendingProposalApplication`。
- 输出：更深的 `pendingProposalApplication` Module、调用点迁移、最小测试和任务文档。

## 影响范围

- `CONTEXT.md`
- `pkg/api/doccreation/proposal_apply.go`
- `pkg/api/doccreation/proposal_revision_write.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`
- `agentic/tasks/202606251435-doccreation-pending-proposal-application/`

## 约束

- 不改公开 Interface。
- 不改数据库结构。
- 不引入跨包 Interface 或 Adapter。
- 不执行任何仓库删除、重置清理或远端删除命令。
- Commit message 的 `task:` 必须与目录名一致。

## 风险

- `ensurePendingProposal` 目前在加载 Document 前执行，迁移时必须保持错误优先级。
- base revision 冲突必须继续返回 `ErrProposalConflict` 并触发冲突标记。
- markdown patch 失败与空正文拒绝必须保持原错误。

## 验收标准

- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build -o /tmp/code-scalpel-server-check ./cmd/server` 通过。
- `git diff --check` 通过。
- 真实 Chromium `/workbench/doc` console 冒烟通过。
- 提交并推送成功；工作区最终干净。
