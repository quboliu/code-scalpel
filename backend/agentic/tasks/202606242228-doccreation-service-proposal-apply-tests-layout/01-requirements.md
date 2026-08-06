# 需求分析

## 背景

`service_test.go` 已拆出多个服务测试簇，但仍包含 Proposal apply 相关测试。生产 implementation 已有 `proposal_apply.go`，且 ADR 0008 明确后端 `applyProposal` 是整体原子应用 Proposal 的契约；测试布局仍未跟上。

## 目标

- 将 Proposal apply 相关服务测试从 `service_test.go` 拆入 `service_proposal_apply_test.go`。
- 保持测试函数名、断言和 fixture 使用方式不变。
- 继续降低 `service_test.go` 的体积和职责混杂度。

## 非目标

- 不修改 `ApplyProposal` / `RejectProposal` production implementation。
- 不调整 Proposal apply 的 Service Interface。
- 不修改 markdown patch 数据结构、handler、DTO 或数据库结构。
- 不实现 partial apply / per-operation apply。

## 用户故事

作为维护者，我希望修改 Proposal 整体采纳、冲突标记或 Revision provenance 写入逻辑时，可以直接打开 `service_proposal_apply_test.go` 找到服务级测试。

作为后续重构执行者，我希望 Proposal apply 测试与 preview helper、template recommendation 等测试分开，减少综合测试文件中的认知跳转。

## 输入输出

- 输入：
  - `TestApplyProposalUsesStructuredAppendSectionPatch`
  - `TestApplyProposalMarksStructuredReplaceSectionConflict`
  - `TestApplyProposalFallsBackToLegacyPreviewWithoutMarkdownPatch`
  - `TestApplyProposalFallsBackToPlanSourceProjectIDs`
- 输出：新增 `pkg/api/doccreation/service_proposal_apply_test.go`。

## 影响范围

- `pkg/api/doccreation/service_test.go`
- `pkg/api/doccreation/service_proposal_apply_test.go`

## 约束

- 只移动测试，不改 production Interface 或 implementation。
- 保留共享 `seedDocCreationProposalFixture` 在 `service_test.go`。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新测试文件 import 不完整会导致编译失败。
- 如果误动 markdown patch helper，会扩大本切片范围。
- `service_test.go` import 可能因迁移后出现未使用项，需按编译反馈清理。

## 验收标准

- `service_proposal_apply_test.go` 包含上述 4 个测试。
- `service_test.go` 不再包含这 4 个 Proposal apply 测试函数。
- 验证命令通过。
