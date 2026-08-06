# 现状分析

## 当前文件形状

`pkg/api/doccreation/references.go` 当前约 290 行，包含三组不同职责：

1. Doc composer adapter：
   - `Reference`
   - `CommandInvocation`
   - `resolvedDocCommand`
   - `applyComposerContextToPlanReq`
   - `supportedDocComposerReferences`
   - `docComposerDroppedError`
2. 资源引用校验 / 读取：
   - `validateSourceProjectIDs`
   - `validateSourceProjectIDsWithDB`
   - `validateTemplateVersion`
   - `findTemplateVersionWithDB`
3. Plan effect 应用与工具：
   - `mergePlanEffectsIntoPlanReq`
   - `mergeDiagramSetIDsIntoPlanJSON`
   - `orderedStringSet`
   - `plansafeRaw`

前序任务已将 DiagramSet reference 读取与 usage 逻辑拆到 `references_diagrams.go`，证明 `references.go` 可以继续按内部 Module 进一步收窄。

## 调用链

- `CreatePlan` 调用 `applyComposerContextToPlanReq`。
- `applyComposerContextToPlanReq` 调用共享 `composerctx.NewResolver(...).Resolve(...)`。
- Resolver 返回 `PlanEffects` 后，`mergePlanEffectsIntoPlanReq` 将：
  - `SourceProjectIDs` 有序去重并回填到 `CreatePlanRequest.SourceProjectIDs`。
  - `DocumentTemplateVersionID` 覆盖到 `CreatePlanRequest.DocumentTemplateVersionID`。
  - `DiagramSetIDs` 合并到 `CreatePlanRequest.PlanJSON.diagram_set_ids`，保留其它 sibling key。

## 领域约定

`CONTEXT.md` 与 ADR 0015 将 `@` 引用定义为结构化上下文附件，Doc 表面消费 `@项目`、`@图集`、`@模板`。共享 composer Module 负责解析引用，Doc Workbench 只把解析结果折叠进 Plan 字段。

## 架构判断

`mergePlanEffectsIntoPlanReq` 是一个内部 Module，Interface 很小，但 Implementation 包含有序去重、template version 覆盖、PlanJSON 合并和 nil-safe raw。按 deletion test，如果删除它，复杂度不会消失，而会散回 composer adapter、plan 创建和测试断言。拆出后可以提高 Locality：后续所有 PlanEffects 回填规则集中在 `references_plan_effects.go`。

## 已有测试

`references_test.go` 已覆盖：

- composer reference 合并 source project、diagram set、writing paradigm。
- `plan_json` 保留 sibling key。
- command prompt 注入。
- dropped reference 错误映射。

本轮移动 Implementation 后应保持这些测试不变并继续通过。
