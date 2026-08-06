# 现状分析

## 当前实现

`GeneratePlan` 当前仍直接包含以下上下文加载代码：

- `validateSourceProjectIDsWithDB`：校验并去重 source project ids，同时把规范化结果写回 `plan.SourceProjectIDs` 的内存值。
- `findTemplateVersionWithDB`：按 `DocumentTemplateVersionID` 加载 template version。
- `findDiagramReferencesWithDB`：从 `PlanJSON.diagram_set_ids` 加载 diagram references。

这些值随后传给 `buildDocumentChangeProposal`，影响 Proposal preview、patch JSON、evidence refs、diagram usages 和 namespace chain。

## 测试现状

现有测试覆盖情况：

- `service_generation_test.go` 覆盖 GeneratePlan 基础路径、agent preview、聊天式前缀清理、空目标 Document 创建。
- `service_proposal_apply_test.go` 覆盖 apply 阶段从 Plan fallback 读取 source/template/diagram。
- `service_evidence_test.go` 覆盖 evidence helper。
- `references_test.go` 覆盖 composer references 合并。

缺口：GeneratePlan 直接使用 source/template/diagram 上下文构造 Proposal 的行为没有专门测试。

## 架构判断

从 Module Depth 看，Plan 生成上下文加载不是 pass-through。删除这个潜在 Module 会把权限校验、template visibility、diagram references 和 plan 内存规范化散回事务编排。抽出后，`GeneratePlan` 只需知道“准备 Plan 生成上下文”，复杂 Implementation 集中在一个文件，提高 Leverage 与 Locality。
