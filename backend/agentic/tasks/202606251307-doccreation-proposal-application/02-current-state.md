# 02 现状分析

## 1. 当前实现位置

- `pkg/api/doccreation/proposal_apply.go`：`ApplyProposal` 和 `applyPendingProposalWithTx`。
- `pkg/api/doccreation/proposal_revision_write.go`：写入 applied Revision 并标记 Proposal applied。
- `pkg/api/doccreation/proposal_context.go`：从 Proposal patch / Plan fallback 构建 Revision context。
- `pkg/api/doccreation/markdown_patch.go`：应用 markdown patch。

## 2. 当前调用链

1. `ApplyProposal`
2. `s.db.Transaction`
3. `applyPendingProposalWithTx`
4. `findOwnedProposalWithDB`
5. `ensurePendingProposal`
6. `findOwnedDocumentWithDB`
7. base Revision conflict 判断
8. `applyProposalMarkdownPatch`
9. 空 markdown 校验
10. `writeAppliedProposalRevisionWithDB`

## 3. 当前问题

- `applyPendingProposalWithTx` 同时承担 flow 编排和 application 准备细节。
- 查找、校验、patch 应用、空内容校验散落在 flow 层，Locality 不够。
- `writeAppliedProposalRevisionWithDB` 输入字段偏多，调用方必须知道 Revision 写入需要 Proposal、Document、nextMarkdown、applyMode、changeKind。

## 4. Depth / Locality 判断

- Proposal application Module 通过 deletion test：删除后，Proposal/Document 查找、conflict 判断和 nextMarkdown 计算会重新回到 flow 层。
- 新 Module 不需要 Adapter；当前没有多种 Proposal application 后端。

## 5. 影响上下游

- 上游：`ApplyProposal` 对外签名不变。
- 下游：Revision 写入、Proposal lifecycle、Document current revision 更新行为不变。
- 测试：`service_proposal_apply_test.go` 覆盖 structured patch、legacy preview、conflict、context fallback。

## 6. 已知问题

- 本切片不处理前端 warning、依赖漏洞或 Node engine 告警。
- 本切片不触碰外部 HTTP Interface 或 schema。
