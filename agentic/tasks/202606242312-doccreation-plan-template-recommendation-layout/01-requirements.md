# 需求分析

## 背景

`pkg/api/doccreation/plans.go` 在拆出 generation 后仍包含 Plan 创建 / 更新 / 确认、template recommendation 和 plan finder。`template_recommendation` 是 PlanJSON 中围绕 Document Template / 写作范式的辅助推荐逻辑，已有 `service_templates_test.go` 覆盖。继续留在 Plan lifecycle 文件里会降低 recommendation 行为的 locality。

## 目标

- 将 Plan template recommendation 相关 helper 从 `plans.go` 拆入 `plans_template_recommendation.go`。
- 保持 recommendation payload、评分、错误语义和 PlanJSON 更新行为不变。
- 让 `plans.go` 更集中于 Plan lifecycle 与 finder。

## 非目标

- 不修改 CreatePlan / UpdatePlan 的调用逻辑。
- 不修改 Document Template / Writing Paradigm 的数据结构。
- 不修改 `template_recommendation` JSON contract。
- 不调整推荐算法或新增推荐 seam / adapter。

## 用户故事

作为维护者，我希望修改 PlanJSON 中的 `template_recommendation` 行为时，可以直接打开 `plans_template_recommendation.go` 与 `service_templates_test.go`。

作为后续重构执行者，我希望 `plans.go` 不再混入 Document Template recommendation helper，以便继续判断 Plan lifecycle Module 的真实深度。

## 输入输出

- 输入：
  - `planJSONWithTemplateRecommendation`
  - `templateRecommendation`
  - `bestTemplateRecommendation`
  - `templateRecommendationScore`
  - `templateRecommendationPayload`
- 输出：新增 `pkg/api/doccreation/plans_template_recommendation.go`。

## 影响范围

- `pkg/api/doccreation/plans.go`
- `pkg/api/doccreation/plans_template_recommendation.go`

## 约束

- 只移动代码，不改 production Interface 或 implementation 逻辑。
- `CreatePlan` 与 `UpdatePlan` 仍调用同名 helper。
- 必须通过 `doccreation` 包测试、API/agent 回归测试、server 构建与 diff 空白检查。

## 风险

- 新文件 import 不完整会导致编译失败。
- `plans.go` import 清理不完整会导致 unused import。
- 若误改 recommendation payload 字段，会破坏前端或测试对 `template_recommendation` 的读取。

## 验收标准

- template recommendation helper 位于 `plans_template_recommendation.go`。
- `plans.go` 不再包含这些 helper implementation。
- 相关验证命令通过。
