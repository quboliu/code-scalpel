# 现状分析

## 领域语义

`CONTEXT.md` 定义 Document 的 markdown 为内容真源，Proposal 接受后产生 Revision。ADR 0008 进一步确认 Doc Workbench 使用 markdown-centric 的 Proposal / Revision 链路，整体 apply 仍是后端契约。

## 当前实现位置

`proposal_render.go` 当前包含：

- Proposal preview 渲染：`renderProposalPreview`、`renderProposalSectionMarkdown`。
- 模板与来源范围渲染：`renderTemplateMarkdown`、`renderSourceScope`。
- 图表 markdown 块渲染：`renderDiagramBlocksMarkdown`。
- markdown section 工具：`extractMarkdownSectionByHeading`、`replaceMarkdownSection`、`findMarkdownSectionLines`、`splitMarkdownLines`、`parseATXHeading`、`normalizeMarkdownHeadingText`、`markdownHeadingTitle`。
- Space 导出默认路径：`defaultSpacePathForDocument`。

## 当前调用关系

- `markdown_patch.go` 使用 `extractMarkdownSectionByHeading`、`replaceMarkdownSection`、`splitMarkdownLines`、`parseATXHeading`。
- `proposal_diagrams.go` 使用 `splitMarkdownLines`、`markdownHeadingTitle`。
- `documents_space_export.go` 使用 `defaultSpacePathForDocument`。
- `proposal_render.go` 自身使用 `replaceMarkdownSection`。

## 当前问题

markdown section 工具的 Module Interface 已经被多个 Implementation 复用，不再是 Proposal preview 的私有细节。删除测试看，若从 `proposal_render.go` 删除这些函数，复杂度会分散回 `markdown_patch.go` 和 `proposal_diagrams.go`，说明该 Module 有保留价值，但 Seam 位置应独立。

`defaultSpacePathForDocument` 则属于 Space export 默认路径策略，放在 Proposal preview 文件内不贴合 locality。

## 上下游

- 上游：Doc Agent preview、Plan goal、markdown patch JSON、diagram markdown blocks。
- 下游：Proposal preview、Proposal apply、diagram extraction、Export to Space。
