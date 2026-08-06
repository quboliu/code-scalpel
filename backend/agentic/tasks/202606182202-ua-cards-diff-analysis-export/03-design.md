# 方案设计

## 最终方案

在 `cardsDiffOverlay.ts` 中新增 `buildCardsDiffAnalysisMarkdown(model, overlay, locale, generatedAt)`。

Markdown 内容：

- 标题：Diff Analysis / 差异影响分析
- 摘要指标：changed files、changed nodes、affected nodes、impacted relations、unmapped files
- Changed Components：列出 changed 文件、package、layer 和可见符号
- Affected Components：列出 affected 节点
- Affected Layers：列出 changed + affected 涉及的 layer
- Impacted Relationships：列出 impacted relations，格式化为 `source --[type]--> target`
- Unmapped Files：列出无法映射的变更文件
- Risk Assessment：根据 affected 数量、跨 layer 数量、unmapped 数量给出风险提示

## UI 接入

- `CardsGraphView` 从 `useCardsDiffOverlay(model)` 取出 `overlay`。
- `CardsHeader` 接收 `diffOverlay` 并传给 `CardsExportMenu`。
- `CardsExportMenu` 当 `diffOverlay.changedNodeIds.size > 0` 时显示 Diff Markdown 导出项。

## 测试

- 新增或扩展单测，验证 Markdown 包含关键章节、关系、unmapped files 和风险说明。

## 验证

- `npm run test -- ua-cards-diff-overlay.test.ts`
- `npx tsc --noEmit`
- `npm run lint`
- `npm run build`
- cached 部署到 3000
- 真实浏览器验证导出菜单出现 Diff Markdown 项。
