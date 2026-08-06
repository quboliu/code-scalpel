# 02 现状分析

## 文档信息

- Task ID: 202606250607-doccreation-proposal-patch-envelope
- 需求标题: 收拢 Proposal patch envelope 装配
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/proposal_build.go`
  - `buildDocumentChangeProposal` 装配 `patch` map、patch status、conflict reason 和 Proposal 模型。
- `pkg/api/doccreation/proposal_preview_source.go`
  - 已收拢 preview source、`generated_by` 与 agent session。
- `pkg/api/doccreation/evidence.go`
  - `generationEvidenceRefs` 与 `proposalNamespaceChain` 提供 evidence 与 namespace 规则。
- `pkg/api/doccreation/references_diagrams.go`
  - `diagramReferenceIDs` 与 `diagramUsagesForDiagramReferences` 提供图集 patch metadata。
- `pkg/api/doccreation/service_generation_test.go`
  - 已覆盖 source/template/diagram patch metadata 与 agent metadata。

## 2. 关键路径

1. `GeneratePlan` 准备 Plan generation context。
2. `buildDocumentChangeProposal` 计算 operation、diagram metadata、preview source、evidence refs。
3. 主流程手写 patch envelope map。
4. `buildMarkdownPatchForProposal` 生成 markdown patch。
5. 主流程根据 error 设置 `patch_status` 和 Proposal status。

## 3. 已知问题

- patch envelope 字段装配没有单独 Interface。
- `buildDocumentChangeProposal` 仍需要知道 source/template/diagram/generated/patch status 所有字段名。
- Deletion test 显示：如果删除当前 map 拼装，复杂度会散回主流程；抽成 Module 后可集中 patch schema 的知识。

## 4. 影响上下游

- 上游：Plan generation context、preview source、markdown patch builder。
- 下游：Proposal response、Proposal apply、Revision context、trace、审计。
- 外部 API：不应变化。

## 5. Explore 结论

使用 `improve-codebase-architecture` 的语言看，patch envelope 装配是 `buildDocumentChangeProposal` 内部一个明显的 Shallow Module 缺口。它的 Interface 现在隐含在 map 字段名里，Implementation 分散在主流程。将其收拢为私有 Module 可以提升 Depth，给调用方 Leverage，并把 patch schema 的 Locality 集中在一处。

本环境未使用 Explore subagent，因为当前没有用户显式授权子代理；改为本地搜索与文件阅读。
