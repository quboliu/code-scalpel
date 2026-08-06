# 现状分析

## 当前实现位置

Evidence / provenance 相关 production implementation 位于：

- `pkg/api/doccreation/evidence.go`：`sourceEvidenceRefs`、`generationEvidenceRefs`、`ensureCitationFootnotesInMarkdown`、`proposalNamespaceChain` 与引用 fallback helper。
- `pkg/api/doccreation/shared_helpers.go`：`sourceProjectIDsFromPatch` 与 `diagramSetIDsFromPlanJSON`。
- `pkg/api/doccreation/plans.go`：生成 Proposal 时组合 source project、Document Template 与 DiagramSet evidence。
- `pkg/api/doccreation/proposals.go`：读取 Proposal / Plan provenance 时使用 source project 与 diagram set helper。

测试当前仍位于 `pkg/api/doccreation/service_test.go`：

- `TestSourceProjectIDsFromPatch`
- `TestDiagramSetIDsFromPlanJSON`
- `TestSourceEvidenceRefs`
- `TestGenerationEvidenceRefsIncludesTemplates`
- `TestEnsureCitationFootnotesInMarkdown`
- `TestProposalNamespaceChainIncludesDrawWhenDiagramRefsExist`

## 关键路径

这些测试覆盖以下行为：

- 从 patch / plan JSON 提取、去重并清理 source project 与 DiagramSet ID。
- source project evidence 必须生成合法 JSON，并包含 citation card 字段。
- generation evidence 必须同时覆盖 project、Document Template 与 DiagramSet。
- markdown preview 必须补引用脚注，重复调用不得重复插入 footnote。
- DiagramSet 存在时 proposal namespace chain 必须包含 `draw`。

## 已知问题

`service_test.go` 同时承载 evidence、template sanitize、template recommendation、基础 helper 等测试。EvidenceRefs 是 Proposal / Revision provenance 的重要契约，继续留在综合文件中降低 locality。

## 影响上下游

本次只移动测试函数。同 package 下 helper 与私有类型仍可见；Go test 发现机制不受文件名变更影响。由于不修改 production implementation，Plan / Proposal / Revision 的 evidence 行为不变。

## 架构判断

`service_evidence_test.go` 不是新 seam。真实 seam 仍是 evidence helper 被 Plan / Proposal generation 调用的 Interface；新文件只是把测试面集中到 evidence/provenance 语义附近，提高 locality 和后续维护 leverage。
