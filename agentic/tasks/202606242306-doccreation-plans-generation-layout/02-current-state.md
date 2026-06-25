# 现状分析

## 当前实现位置

`pkg/api/doccreation/plans.go` 当前包含：

- `CreatePlan`
- `GetPlan`
- `UpdatePlan`
- template recommendation helper
- `ConfirmPlan`
- `prepareDocAgentRequest`
- `GeneratePlan`
- plan finder helper

其中 `GeneratePlan` 负责：

- 可选调用 Doc Agent runner。
- 在 transaction 中读取 Plan、source project、Document Template 和 DiagramSet 引用。
- 创建目标 Document 或读取现有 Document。
- 生成 Proposal preview、EvidenceRefs、markdown patch 和 patch metadata。
- 持久化 Proposal 与 trace graph。
- 在 auto apply 模式下应用 Proposal 并返回 Revision。

## 相关测试

Proposal generation 测试已独立位于：

- `pkg/api/doccreation/service_generation_test.go`

覆盖：

- 使用 Doc Agent runner result 生成 Proposal。
- 剥离 Doc Agent conversational preamble。

## 领域语境

`CONTEXT.md` 明确：

- **Plan** 是创作意图规格。
- 一个 **Plan** 驱动 AI 产出一个或多个 **Proposal**。
- 一个 **Proposal** 应用到一个 **Document**，产生一个新 **Revision**。

因此 Proposal generation 是 Plan lifecycle 的下游执行行为，适合从 Plan CRUD 文件中分离。

## 已知问题

`plans.go` 目前把 Plan CRUD、template recommendation、agent request preparation 和 Proposal generation 混在一个文件中。`GeneratePlan` 是高密度路径，继续放在综合文件里会降低 locality。

## 影响上下游

本次只移动同 package 方法。Go 编译不受文件名影响，handler、测试和调用点仍调用同一个 `Service.GeneratePlan` 方法，业务行为不变。

## 架构判断

`plans_generation.go` 不是新 seam。真实 seam 仍是 `GeneratePlan` 的 Service Interface 与可选 `DocAgentRunner` Adapter；本切片只把 generation implementation 放到更明确的位置，提高 locality 和维护 leverage。
