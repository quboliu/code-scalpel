# 现状分析

## 领域语义

`CONTEXT.md` 定义：

- Proposal：AI 针对 Document 生成的一次编辑建议，接受后产生新 Revision。
- 图集（DiagramSet）：可作为 Doc Workbench 的 Context attachment，被 Proposal 生成时引用。
- 图范式和引擎 Skill 在 ADR 0014 中被定义为图相关能力，但本任务只处理已有 Workbench Doc markdown 图表块规则，不触碰这些 P 级实体。

## 当前实现

`proposal_render.go` 当前包含：

- Proposal preview 渲染。
- 写作范式模板替换。
- 来源范围渲染。
- Workbench Doc 图表块渲染和注入。
- diagram engine 白名单。
- Proposal summary 和 title helper。

`proposal_diagrams.go` 的 `extractProposalDiagramBlocks` 也使用 `allowedDiagramEngine` 过滤 fenced code block。

## 当前问题

`allowedDiagramEngine` 和图表块 marker 规则同时影响：

- `renderProposalPreview` 生成 Proposal preview。
- `GeneratePlan` 后处理中 `ensureDiagramBlocksInMarkdown` 注入图表块。
- `SaveProposalDiagramAsset` 从 Proposal preview 中提取 fenced diagram block。

这些规则的 Module Interface 已经被多个 caller 使用。删除测试看，若把规则从 `proposal_render.go` 删除并内联到调用方，复杂度会扩散到 preview、generation、diagram asset 保存三个位置。因此它应该作为独立 package-private Module 保留。

## 上下游

- 上游：`diagramReference`、Plan 中选中的图集、Doc Agent preview。
- 下游：Proposal preview、Proposal patch、diagram asset 保存。
