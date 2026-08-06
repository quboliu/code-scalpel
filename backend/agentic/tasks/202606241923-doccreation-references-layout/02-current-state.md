# 现状分析

## 当前实现位置

`references.go` 当前承载：

- Doc Workbench 的结构化 `Reference`
- `/` 命令结构 `CommandInvocation`
- Composer reference kind 常量
- `applyComposerContextToPlanReq`
- `mergePlanEffectsIntoPlanReq`
- `mergeDiagramSetIDsIntoPlanJSON`
- 引用集合小工具

`service.go` 当前承载：

- `diagramReference`
- `validateSourceProjectIDs`
- `validateSourceProjectIDsWithDB`
- `validateTemplateVersion`
- `findTemplateVersionWithDB`
- `validateDiagramSetIDsWithDB`
- `findDiagramReferencesWithDB`

这些 helper 被 `plans.go`、`presets.go`、`proposals.go` 和 rendering helper 复用。

## 调用面

- Plan 创建/更新/生成通过 source/template/diagram helper 校验输入和水合 diagram references。
- Preset 创建复用同一批校验 helper。
- Proposal apply 复用同一批 helper 回填 Revision provenance。
- Rendering helper 使用 `diagramReference` 渲染图表草案和 evidence。

## 关键路径

```text
CreatePlan / UpdatePlan / GeneratePlan
-> validateSourceProjectIDs / validateTemplateVersion / validateDiagramSetIDsWithDB
-> findTemplateVersionWithDB / findDiagramReferencesWithDB
```

```text
ApplyProposal
-> sourceProjectIDsForProposalWithDB / templateVersionIDForProposalWithDB / diagramUsagesForProposalWithDB
-> shared reference validation helpers
```

## 已知问题

- `service.go` 顶部混放 Service 构造与 Context attachment / 资产引用校验，文件 interface 不够清晰。
- `references.go` 已经是 Composer @ 引用 Adapter，但不承载后续资产校验，引用链路 locality 不完整。

## 上下游影响

本轮移动后，调用者仍在同 package 内访问相同方法和类型。HTTP contract、数据库访问语义和测试入口不变。
