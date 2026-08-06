# 现状分析

## 当前能力

- `buildCardsDiffOverlay()` 能计算 changed / affected / impactedRelationIds / unmappedFiles。
- `useCardsDiffOverlay(model)` 能把 overlay 接进 Cards 视图。
- `CardsExportMenu` 已有 PNG、SVG、JSON、Overview JSON、Onboarding Markdown、Nodes CSV、Edges CSV。

## 缺口

- Diff Overlay 结果目前只用于图上高亮。
- 没有 Markdown 影响分析。
- 导出菜单没有接收 diff overlay。
- locale 中没有 Diff Analysis 导出文案。

## UA 参考

UA `diff-analyzer.ts` 的 `formatDiffAnalysis(ctx)` 会输出：

- Changed Components
- Affected Components
- Affected Layers
- Impacted Relationships
- Unmapped Files
- Risk Assessment

Cards 需要按自己的 `CardsGraphModel` 生成等价 Markdown。
