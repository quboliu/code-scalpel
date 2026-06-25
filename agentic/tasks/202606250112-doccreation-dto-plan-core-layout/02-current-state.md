# 现状分析：Plan 核心 DTO 分布

## 当前实现位置

Plan / Proposal / Preset 协议当前分散在三类通用文件中：

- `dto_requests.go`：`CreatePlanRequest`、`UpdatePlanRequest`、`CreatePresetRequest`、`UsePresetRequest`
- `dto_responses.go`：`DocumentChangeProposalResponse`、`DocCreationPresetResponse`、`ListPresetsResponse`、`UsePresetResponse`、`ListProposalsResponse`、`DocCreationPlanResponse`、`GeneratePlanResponse`、`ApplyProposalResponse`
- `dto.go`：`toProposalResponse`、`toPlanResponse`、`toPresetResponse`

相关调用点：

- `handler_plans.go` 绑定 Plan request 并返回 Plan / GeneratePlan response。
- `handler_proposals.go` 返回 Proposal 列表、apply / reject / diagram save 相关 response。
- `handler_presets.go` 绑定 Preset request 并返回 Preset response。
- `plans.go`、`presets.go`、`references.go` 使用 request 类型。
- `references_test.go`、`service_presets_test.go`、`service_templates_test.go` 等测试覆盖 Plan / Preset 行为。

## 领域约束

`CONTEXT.md` 将 **Plan** 定义为一次创作的意图规格，将 **Proposal** 定义为 AI 针对 Document 的编辑建议。ADR 0015 规定 Composer 的结构化 `@` 引用与 `/` 命令会折叠进 Plan 字段。本轮只移动协议代码，不调整这些领域规则。

## 问题

- Plan / Proposal / Preset 的 request、response、mapper 分散，主闭环协议 Module 的 Locality 不足。
- `dto_requests.go` 已只剩 Plan / Preset request，迁移后可删除空壳文件。
- `dto_responses.go` 混合错误响应和主闭环 response，文件命名比实际职责更泛。
- `dto.go` 同时承载 mapper、helper、`templateVersionRecord`，当前已接近可以继续拆深。

## 结论

本轮适合新增 `dto_plan.go`，集中 Plan / Proposal / Preset 协议 Module。`templateVersionRecord` 和通用 helper 留给后续切片，避免把不同原因变化的 Implementation 混在一次提交里。
