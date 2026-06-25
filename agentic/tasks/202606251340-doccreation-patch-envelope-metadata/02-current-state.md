# 02 现状分析

## 文档信息

- Task ID: 202606251340-doccreation-patch-envelope-metadata
- 需求标题: 收拢 Proposal patch envelope metadata
- 日期: 2026-06-25
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/doccreation/proposal_patch_envelope.go`
  - `proposalPatchEnvelopeInput` 平铺 metadata 字段与 preview/patch 内容字段。
  - `buildProposalPatchEnvelope` 直接读取平铺字段组装 PatchJSON。
- `pkg/api/doccreation/proposal_patch_preparation.go`
  - `proposalPatchPreparation.envelopeInput` 负责把 preparation 字段逐个传给 envelope input。
- `pkg/api/doccreation/proposal_patch_envelope_test.go`
  - 测试直接构造平铺 envelope input。

## 2. 关键路径

1. `prepareProposalPatch`
2. `proposalPatchPreparation.envelopeInput`
3. `buildProposalPatchEnvelope`
4. 生成 PatchJSON metadata
5. 处理 ready/conflict status

## 3. 已知问题

- metadata 与 patch 内容字段混在同一个 input Interface。
- 调用方需要知道 envelope 所需的 metadata 细节。
- 新增 metadata 时容易漏改 preparation、tests 或 envelope。

## 4. Depth / Locality 评估

- 当前 `proposalPatchEnvelopeInput` 偏浅：字段列表几乎等于 Implementation 所需的每个 metadata 原子。
- 删除测试下，如果没有 metadata Module，复杂度会回流到所有 envelope input 构造点。
- 应新增 `proposalPatchMetadata`，让 envelope 的 Interface 更深，metadata 的构造和 PatchJSON 写入集中到一个 Module。

## 5. 上下游影响

- 上游: `proposalPatchPreparation` 继续准备 diagram/source/session/template 信息。
- 下游: `buildDocumentChangeProposal` 与 Proposal apply 不应感知本次改动。
- 测试: patch envelope ready/conflict 测试继续覆盖行为。

## 6. 结论

本切片应把 metadata 字段簇收拢成内部结构，并让 patch envelope input 分离 metadata 与 content。
