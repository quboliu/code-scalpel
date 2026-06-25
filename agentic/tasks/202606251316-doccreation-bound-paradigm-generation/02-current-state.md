# 02 现状分析

## 文档信息

- Task ID: 202606251316-doccreation-bound-paradigm-generation
- 需求标题: 统一 Plan generation 的绑定写作范式选择
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/agent_request.go`
  - `prepareDocAgentRequestContextWithDB` 先读取 Plan generation context，再读取目标 Document。
  - 如果 Plan 没有显式 `DocumentTemplateVersionID`，且 Document 有 `BoundTemplateVersionID`，会读取绑定范式给 Doc Agent。
- `pkg/api/doccreation/plan_generation_context.go`
  - `preparePlanGenerationContextWithDB` 当前读取 source projects、Plan 显式写作范式和 diagram refs。
- `pkg/api/doccreation/plan_proposal_draft.go`
  - `preparePlanProposalDraftWithDB` 使用 generation context 中的 template 构造 Proposal。
- `pkg/api/doccreation/proposal_build.go`
  - `buildDocumentChangeProposal` 用 template 生成 preview、patch metadata 和 EvidenceRefs。

## 2. 关键路径

### 2.1 有 Doc Agent runner

1. `GeneratePlan`
2. `prepareDocAgentRequest`
3. `prepareDocAgentRequestContextWithDB`
4. Doc Agent 消费 template
5. `generatePlanWithDB`
6. `preparePlanProposalDraftWithDB`
7. `buildDocumentChangeProposal`
8. `executeGeneratedProposalWithDB`

### 2.2 无 Doc Agent runner

1. `GeneratePlan`
2. `generatePlanWithDB`
3. `preparePlanProposalDraftWithDB`
4. `buildDocumentChangeProposal`
5. `executeGeneratedProposalWithDB`

## 3. 已知问题

- `prepareDocAgentRequestContextWithDB` 的绑定范式回退规则没有被 Proposal build 事务路径复用。
- 无 Doc Agent runner 的 rule-based fallback 完全看不到 Document 绑定范式。
- 有 Doc Agent runner 时，agent 输入与 Proposal metadata 可能出现不一致：Agent 被绑定范式指导，但 Proposal `patch_json` / `evidence_refs` 未记录该范式。

## 4. Depth / Locality 评估

- 当前写作范式选择规则是浅 Module：调用方必须知道 Plan 与 Document 两处字段的优先级。
- 删除测试下，如果删除 agent request 里的绑定范式回退，复杂度不会集中消失，而会在 Proposal build、agent request 和未来 Revision context 中重复出现。
- 应把该规则收拢到一个内部 Module，形成更深的 Interface，提升 Leverage 与 Locality。

## 5. 上下游影响

- 上游: `CreatePlan` / `UpdatePlan` 仍负责 Plan 显式范式。
- 下游: Proposal patch metadata、EvidenceRefs、Revision context 会因 metadata 更完整而受益。
- 权限: 仍通过 `findTemplateVersionWithDB`，不新增权限语义。

## 6. 结论

现状存在真实的 Module 深度不足和语义漂移。本切片应把写作范式选择规则集中成一个私有 resolver Module，并让 agent request 与 Proposal build 共用。
