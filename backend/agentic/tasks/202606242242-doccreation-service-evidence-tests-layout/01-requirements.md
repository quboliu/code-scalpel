# 需求分析

## 背景

`pkg/api/doccreation/service_test.go` 在 preview 测试拆分后仍包含 source/evidence/provenance helper 测试。production implementation 已有 `evidence.go` 承载 EvidenceRefs、引用脚注与 proposal namespace chain；部分 source / diagram ID 提取 helper 虽位于 `shared_helpers.go`，但主要服务 Plan / Proposal provenance 与证据引用链路。测试继续留在综合文件中会降低 evidence Module 的 locality。

## 目标

- 将 source/evidence/provenance 相关测试从 `service_test.go` 拆入 `service_evidence_test.go`。
- 保持测试函数名、测试数据、断言和执行语义不变。
- 继续降低 `service_test.go` 的体积和职责混杂度。

## 非目标

- 不修改 `generationEvidenceRefs`、`sourceEvidenceRefs`、`ensureCitationFootnotesInMarkdown` 或 `proposalNamespaceChain` production implementation。
- 不修改 Plan / Proposal / Document / Revision 的 Service Interface 或数据结构。
- 不调整 EvidenceRefs JSON contract、markdown footnote 文案或 namespace chain 语义。
- 不处理 Document Template recommendation 或 template sanitize 测试。

## 用户故事

作为维护者，我希望修改 EvidenceRefs、引用脚注或图表 namespace chain 时，可以直接打开 `service_evidence_test.go` 找到服务级 helper 测试。

作为后续重构执行者，我希望 `service_test.go` 继续瘦身，让 template sanitize、template recommendation、基础 helper 等剩余关注点可以独立拆分。

## 输入输出

- 输入：
  - `TestSourceProjectIDsFromPatch`
  - `TestDiagramSetIDsFromPlanJSON`
  - `TestSourceEvidenceRefs`
  - `TestGenerationEvidenceRefsIncludesTemplates`
  - `TestEnsureCitationFootnotesInMarkdown`
  - `TestProposalNamespaceChainIncludesDrawWhenDiagramRefsExist`
- 输出：新增 `pkg/api/doccreation/service_evidence_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_evidence_test.go`

## 约束

- 只移动测试，不改 production Interface 或 implementation。
- 同 package 测试继续复用 `mustMarshalMap` 与 `templateVersionRecord`。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新测试文件 import 不完整会导致编译失败。
- 迁移后 `service_test.go` 可能出现 unused import，需要按编译反馈清理。
- 若误把 template sanitize 或 recommendation 测试混入，会扩大本切片范围。

## 验收标准

- `service_evidence_test.go` 包含上述 6 个测试。
- `service_test.go` 不再包含上述 6 个 source/evidence/provenance 测试函数。
- 验证命令通过。
