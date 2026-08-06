# 现状分析

## 当前实现位置

`plans.go` 当前包含：

- `CreatePlan`
- `GetPlan`
- `UpdatePlan`
- template recommendation helper
- `ConfirmPlan`
- plan finder helper

template recommendation helper 包括：

- `planJSONWithTemplateRecommendation`
- `templateRecommendation`
- `bestTemplateRecommendation`
- `templateRecommendationScore`
- `templateRecommendationPayload`

## 调用链

`CreatePlan` 在生成初始 `plan_json` 后调用 `planJSONWithTemplateRecommendation`。

`UpdatePlan` 在更新字段并重新读取 Plan 后再次刷新 `plan_json` 中的 `template_recommendation`。

`templateRecommendation` 在用户显式选择 Document Template Version 时标记 `selected=true`；未显式选择时从 `ListTemplates` 中选一个建议模板并标记 `selected=false`。

## 相关测试

`service_templates_test.go` 中的 `TestCreatePlanAddsTemplateRecommendation` 覆盖：

- 创建 Plan 时写入 `template_recommendation`。
- 推荐项包含 `template_version_id`。
- 未显式选择时 `selected=false`。

## 领域语境

`CONTEXT.md` 与 ADR 0011 已明确：

- Document Template canonical 是写作范式。
- 写作范式是共享的一等实体，不是 markdown 大纲。
- 创作时可借用写作范式指导新 Document。

template recommendation 是 Plan 创建 / 更新时围绕写作范式的辅助行为，而不是 Plan CRUD 本身。

## 已知问题

`plans.go` 仍把 Plan lifecycle 和 template recommendation helper 混在一起。虽然这些 helper 不是独立 seam，但它们具备稳定的内部 Interface 和独立测试，应放入更明确的文件。

## 影响上下游

本次只移动同 package helper。Go 编译不受文件名影响，`CreatePlan`、`UpdatePlan` 和测试仍调用同名 helper，业务行为不变。

## 架构判断

`plans_template_recommendation.go` 不是新 seam。真实 seam 仍是 Plan Service Interface 与 Document Template 查询 helper；本切片只提高 recommendation Module 的 locality。
