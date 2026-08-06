# 现状分析

## 当前实现位置

`service.go` 当前仍包含以下 markdown/render helper：

- `renderProposalSectionMarkdown`
- `extractMarkdownSectionByHeading`
- `replaceMarkdownSection`
- `findMarkdownSectionLines`
- `splitMarkdownLines`
- `parseATXHeading`
- `normalizeMarkdownHeadingText`
- `defaultSpacePathForDocument`
- `renderProposalPreview`
- `renderTemplateMarkdown`
- `renderSourceScope`
- `ensureDiagramBlocksInMarkdown`
- `renderDiagramBlocksMarkdown`
- `markdownDiagramEngine`
- `markdownHeadingTitle`
- `allowedDiagramEngine`
- `proposalSummary`
- `titleFromGoal`

## 调用面

- `plans.go` 调用 `titleFromGoal`、`renderProposalPreview`、`ensureDiagramBlocksInMarkdown`、`proposalSummary`。
- `markdown_patch.go` 调用 markdown section helper 和 `truncateString`。
- `proposal_diagrams.go` 调用 `splitMarkdownLines`、`markdownHeadingTitle`、`allowedDiagramEngine`。
- `documents.go` 调用 `defaultSpacePathForDocument`。
- `service_test.go` 覆盖 Proposal render 行为。

## 关键路径

```text
GeneratePlan
-> renderProposalPreview
-> renderTemplateMarkdown / renderSourceScope / renderDiagramBlocksMarkdown
-> Proposal preview_markdown
```

```text
ApplyProposal markdown patch
-> extractMarkdownSectionByHeading / replaceMarkdownSection
-> Revision markdown
```

## 已知问题

- markdown/render helper 和通用 helper 混在 `service.go` 中，维护者需要扫过构造、归一化和 JSON helper 才能定位 Proposal output 生成。
- Render 逻辑是一个有行为含义的 Module，却没有独立文件承载。

## 上下游影响

本轮只移动文件位置。同 package 可见性不变，调用者无需修改。
