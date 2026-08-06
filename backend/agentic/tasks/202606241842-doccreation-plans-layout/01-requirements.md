# 需求分析

## 背景

`pkg/api/doccreation/service.go` 已经通过多片切分移出 trace、markdown patch、proposal apply、template、preset 等逻辑，但仍有 2759 行。`Plan` 是 Doc Workbench 的核心领域概念之一，当前 Plan 生命周期方法仍占据 `service.go` 中部的大块区域，并与 DLP、Document helper、Proposal helper 混在同一文件里。

## 目标

- 把 Plan 生命周期相关实现集中到独立 `plans.go`。
- 保持现有 `Service` 方法、HTTP 路由、DTO、数据库 schema、错误语义和测试行为不变。
- 为后续进一步拆 Document、DLP、Proposal rendering 等区域降低阅读成本。

## 非目标

- 不重写 Plan 状态机。
- 不改变 `GeneratePlan` 的 rule-based fallback 或 Doc Agent runner 行为。
- 不新增 interface、adapter、数据库 migration 或 HTTP 合约。
- 不调整测试用例断言。

## 用户故事

作为维护者，我希望 Plan 的创建、编辑、确认和生成路径在一个文件里，以便审视「一次创作意图规格如何变成 Proposal」时，不需要在巨型 `service.go` 里跨越多个无关区域。

## 输入输出

输入是当前 `service.go` 中的 Plan 相关方法与 helper；输出是同 package 下新增的 `pkg/api/doccreation/plans.go`，并从 `service.go` 删除对应实现。

## 影响范围

- `pkg/api/doccreation/service.go`
- 新增 `pkg/api/doccreation/plans.go`
- 本任务文档目录

## 约束

- 先完成需求、现状、设计文档，再改代码。
- 仅做同 package 机械搬迁，避免行为改动混入。
- 文档使用新加坡中文。
- 不派生子代理；当前工具规则要求用户明确要求子代理/并行代理时才可使用。

## 风险

- `plans.go` 依赖较多既有 helper，例如 Document 查询、模板查询、diagram 引用、markdown patch、trace graph、auto apply；移动时 import 容易遗漏。
- `GeneratePlan` 较长，若同时重写实现会扩大风险。本片只搬迁，不重排内部逻辑。

## 验收标准

- `CreatePlan`、`GetPlan`、`UpdatePlan`、`ConfirmPlan`、`prepareDocAgentRequest`、`GeneratePlan` 位于 `plans.go`。
- `planJSONWithTemplateRecommendation`、`templateRecommendation`、`bestTemplateRecommendation`、`templateRecommendationScore`、`templateRecommendationPayload` 位于 `plans.go`。
- `findOwnedPlan`、`findOwnedPlanWithDB` 位于 `plans.go`。
- `service.go` 不再包含上述实现。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
