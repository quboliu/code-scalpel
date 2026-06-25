# 现状分析

## 当前实现位置

Document Template 相关 production implementation 位于：

- `pkg/api/doccreation/templates.go`：`CreateTemplateFromDraft`、`ListTemplates` 与模板版本创建。
- `pkg/api/doccreation/plans.go`：`planJSONWithTemplateRecommendation`、`templateRecommendation` 与 `templateRecommendationPayload`。
- `pkg/api/doccreation/evidence.go`：生成 preview / template 时涉及的 provenance 清理输入。

测试当前仍位于 `pkg/api/doccreation/service_test.go`：

- `TestCreateTemplateFromDraftSanitizesWorkbenchProvenance`
- `TestCreatePlanAddsTemplateRecommendation`

## 关键路径

这些测试覆盖以下行为：

- 从 Document 生成模板时，sanitize 必须泛化标题、清理项目 UUID、DiagramSet marker、DLP secret 和 citation footnote。
- 创建出的 Document Template 必须归属当前用户，默认版本指向新版本。
- `ListTemplates` 能读回新建模板版本。
- `CreatePlan` 在未显式选择模板时，能向 `plan_json` 写入 `template_recommendation`，并标记 `selected=false`。

## 已知问题

`service_test.go` 中这两个测试和基础 helper / shared fixture 混在一起。Document Template 是文档创作领域的一等实体，测试应靠近 template implementation，以提高 locality。

## 影响上下游

本次只移动测试函数。同 package 下 helper 与私有类型仍可见；Go test 发现机制不受文件名变更影响。由于不修改 production implementation，Document Template 创建、sanitize 与 Plan recommendation 行为不变。

## 架构判断

`service_templates_test.go` 不是新 seam。真实 seam 仍是 `CreateTemplateFromDraft` / `CreatePlan` 的 Service Interface；新文件只是把测试面集中到 Document Template 语义附近，提高 locality 和维护 leverage。
