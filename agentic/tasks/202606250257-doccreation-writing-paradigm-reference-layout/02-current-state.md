# 现状分析

## 当前实现位置

`references.go` 当前包含：

- Doc composer Adapter：`applyComposerContextToPlanReq`、reference / command adapter 和 dropped reference 错误映射。
- Writing paradigm version 校验：`validateTemplateVersion`、`findTemplateVersionWithDB`。
- Command prompt 拼接：`buildGoalWithCommandPrompt`。

前序已拆出：

- `references_diagrams.go`：DiagramSet reference 校验、读取和 usage helper。
- `references_plan_effects.go`：PlanEffects 回填 `CreatePlanRequest`。
- `references_projects.go`：source project reference 校验。

## 调用点

`validateTemplateVersion` / `findTemplateVersionWithDB` 当前被以下路径复用：

- `plans.go`：Create / Update Plan 校验 selected writing paradigm version。
- `presets.go`：Preset 保存时校验 writing paradigm version。
- `plans_generation.go`：Proposal generation 读取 template body 与 evidence。
- `proposals.go`：从 proposal patch 或 plan 解析 template version。
- `plans_template_recommendation.go`：计划 JSON 推荐 payload 读取 selected template。

这说明 writing paradigm reference 查询不是 composer Adapter 私有逻辑，而是 Doc Creation 多条路径共享的内部 Module。

## 领域约定

`CONTEXT.md` 与 ADR 0015 定义：

- writing paradigm 的 canonical `@` 引用使用 `document_template_versions.id`。
- 旧 `document_templates.id` 只作为兼容输入处理。
- `@` 引用原则上 owner-scoped，平台 system/builtin 资源是例外。
- Doc 表面只暴露 codeset / diagram_set / writing_paradigm 三类 `@` 引用。

当前 `findTemplateVersionWithDB` 通过 `assets.ScopeFor(...).Visible(userID).PublishedPointerEquals("v.id")` 表达 system/public/self 与 published pointer 规则。本轮不改变这些规则。

## 架构判断

按 Module / Interface / Implementation 语言看，`findTemplateVersionWithDB` 的 Interface 很小，但 Implementation 隐藏了 SQL join、select 字段、active status、visibility scope、published pointer 和 not-found 错误语义。删除它会让这些规则散回 Plan、Preset、Proposal、generation 与 recommendation 调用点，因此它是有 Depth 的内部 Module。拆出后能提升 Locality，并为后续审查 writing paradigm 版本引用留下清晰 Seam。

## 已有测试

- `references_test.go` 覆盖 composer `@writing_paradigm` 兼容输入。
- `service_generation_test.go` / `service_preview_test.go` / `service_evidence_test.go` 覆盖生成与预览中 template record 的使用。
- `service_templates_test.go` / `paradigm_service_test.go` 覆盖范式创建、发布和列表行为。
- 更宽 `./pkg/api/... ./pkg/agent/...` 测试可防止跨路径回归。
