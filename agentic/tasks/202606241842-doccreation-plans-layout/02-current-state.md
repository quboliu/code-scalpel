# 现状分析

## 当前实现位置

Plan 相关逻辑当前集中在 `pkg/api/doccreation/service.go`：

- `CreatePlan`
- `GetPlan`
- `UpdatePlan`
- `planJSONWithTemplateRecommendation`
- `templateRecommendation`
- `bestTemplateRecommendation`
- `templateRecommendationScore`
- `templateRecommendationPayload`
- `ConfirmPlan`
- `prepareDocAgentRequest`
- `GeneratePlan`
- `findOwnedPlan`
- `findOwnedPlanWithDB`

HTTP 入口位于 `pkg/api/doccreation/handler.go`，DTO 位于 `pkg/api/doccreation/dto.go`。Composer 解析已在 `references.go`，Plan 仍通过 `CreatePlanRequest` 接入解析结果。

## 关键路径

`handler.go` 的 `/plans` 路由调用 `Service` 方法：

- `POST /plans` → `CreatePlan`
- `GET /plans/:id` → `GetPlan`
- `PATCH /plans/:id` → `UpdatePlan`
- `POST /plans/:id/confirm` → `ConfirmPlan`
- `POST /plans/:id/generate` → `GeneratePlan`

`GeneratePlan` 是最重路径：读取并校验 Plan，解析 source project、模板和 diagram 引用，创建或读取 Document/Revision，生成 Proposal，持久化 trace graph，并在 auto apply 模式下应用 Proposal。

## 已知问题

- `service.go` 仍是包内最大文件，Plan 主路径与 DLP、Document collaborator、Proposal rendering helper 混排。
- `Plan` 在 `CONTEXT.md` 中是一等领域概念，但实现 locality 仍不足。
- `findOwnedPlanWithDB` 被 `project_discovery.go`、`web_search.go` 和 preset 逻辑复用，留在巨型 helper 区不利于定位 Plan owner-scoped 查询语义。

## 上下游影响

本片只移动同 package 代码，不改变可见性和方法名。上游 handler、测试和其他文件仍调用同一 `Service` 方法或 helper。下游模型、数据库和 agent runner 不受影响。

## 领域与 ADR 依据

- `CONTEXT.md` 定义 `Plan` 为一次创作的意图规格，AI 据此生成 Proposal。
- `CONTEXT.md` 定义 `模板（写作范式 / Document Template）`，Plan 通过 `DocumentTemplateVersionID` 消费模板。
- ADR 0011 确认模板是写作方法论，不是产品 Skill；本片保持 Plan 对模板的既有引用方式，不改变语义。
