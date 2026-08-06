# 02 现状分析

## 文档信息

- Task ID: 202606251333-doccreation-proposal-patch-preparation
- 需求标题: 收拢 Proposal patch preparation
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/proposal_build.go`
  - `buildDocumentChangeProposal` 直接编排 Proposal 构造全流程。
- `pkg/api/doccreation/proposal_preview_source.go`
  - 根据 Doc Agent result 或 rule-based fallback 选择 preview source。
- `pkg/api/doccreation/proposal_preview_enrichment.go`
  - 给非 replace_range preview 补 diagram blocks 和 citation footnotes。
- `pkg/api/doccreation/markdown_patch.go`
  - 根据 preview 和 operation 构造 markdown patch。
- `pkg/api/doccreation/proposal_patch_envelope.go`
  - 把 patch、metadata、status 和 preview 包装成 patch envelope。

## 2. 关键路径

1. `buildDocumentChangeProposal`
2. 计算 operation、diagram ids、diagram usages。
3. 计算 preview source。
4. 生成 EvidenceRefs。
5. enrich preview。
6. build markdown patch。
7. build patch envelope。
8. 构造 `models.DocumentChangeProposal`。

## 3. 已知问题

- 主函数知道太多顺序细节。
- preview enrichment 与 markdown patch 的关系没有一个集中 Interface 表达。
- 如果未来调整 diagram/evidence enrichment，容易改到主 Proposal 构造逻辑。

## 4. Depth / Locality 评估

- 当前 `buildDocumentChangeProposal` 是偏浅 Module：Interface 看似只有 `proposalBuildInput`，但 Implementation 暴露了多个可单独变化的中间概念。
- 删除测试下，若删除 patch preparation 逻辑，复杂度不会消失，而会回流到 Proposal build 主函数。
- 应新增一个内部 Module，把 preview source、EvidenceRefs、diagram metadata、enriched preview、markdown patch 和 envelope input 集中。

## 5. 上下游影响

- 上游: `preparePlanProposalDraftWithDB` 仍传入 `proposalBuildInput`。
- 下游: `executeGeneratedProposalWithDB` 和 Proposal application 不应感知本次改动。
- 测试: 现有 preview source、preview enrichment、patch envelope 和 GeneratePlan 测试应继续覆盖行为。

## 6. 结论

本切片适合新增 `proposalPatchPreparation` Module，让 Proposal build 主函数只处理最终模型构造，提升 Leverage 与 Locality。
