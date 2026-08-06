# 现状分析

## 当前实现位置

- `references.go`
  - composer adapter：`applyComposerContextToPlanReq`
  - `Reference` / `CommandInvocation` / `resolvedDocCommand`
  - Project reference：`validateSourceProjectIDs*`
  - Writing Paradigm reference：`validateTemplateVersion`、`findTemplateVersionWithDB`
  - DiagramSet reference：`diagramReference`、`validateDiagramSetIDsWithDB`、`findDiagramReferencesWithDB`
  - Plan effects 合并：`mergePlanEffectsIntoPlanReq`、`mergeDiagramSetIDsIntoPlanJSON`
- `shared_helpers.go`
  - plan / patch JSON helper
  - `diagramReferenceIDs`
  - `diagramUsagesForDiagramReferences`

## 关键路径

1. Composer `@图集` 通过 `RefKindDiagramSet` 被 `applyComposerContextToPlanReq` 接收。
2. Shared composer resolver 产出 `PlanEffects.DiagramSetIDs`。
3. `mergePlanEffectsIntoPlanReq` 将 DiagramSet ID 合并进 `PlanJSON.diagram_set_ids`。
4. `CreatePlan` / `UpdatePlan` / `GeneratePlan` 等路径通过 `validateDiagramSetIDsWithDB` 校验可见性。
5. `GeneratePlan` / proposal render 路径通过 `findDiagramReferencesWithDB` 读取 diagram metadata 并生成 usage。

## 领域约定

`CONTEXT.md` 与 ADR 0015 明确：

- composer 上 `@图集` 是创作上下文资源之一。
- canonical kind 包含 codeset / 文档 / 图集 / 写作范式 / 图范式。
- Doc 表面当前只使用 `@项目`、`@图集`、`@模板` 三种资源。

`CONTEXT.md` 与 ADR 0013 / 0019 同时记录：`DiagramSet` 是作品层资产，当前 owner / visibility 仍处在过渡模型中；本轮不改变该权限模型。

## 当前问题

`references.go` 的 Interface 表面是 Doc composer reference adapter，但 Implementation 内混入了三种资源类型的具体查询细节。按 deletion test，如果删除 diagram reference 逻辑，复杂度不会消失，而会回到 plan 校验、proposal render 和 markdown patch 调用链；它是一个真实内部 Module。拆出后，DiagramSet reference 的权限、读取和 usage metadata 会集中，提升 locality。

## 上下游影响

- `applyComposerContextToPlanReq` 不需要行为变化。
- `plans.go`、`plans_generation.go`、`proposals.go`、`proposal_render.go`、`markdown_patch.go` 仍调用同名 helper。
- `references_test.go` 和更宽测试覆盖 composer `@图集` 路径。
