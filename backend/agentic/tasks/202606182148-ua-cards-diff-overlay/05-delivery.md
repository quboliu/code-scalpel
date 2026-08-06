# 交付总结

本任务完成 Cards 视图 Diff Overlay 的第一阶段完整接入。

## 已完成

- 新增 `cardsDiffOverlay.ts`，支持从 URL query / localStorage 解析变更文件。
- 根据 Cards 模型计算：
  - changed 文件、符号、package、layer；
  - 与 changed 符号一跳相连的 affected 节点；
  - impacted relation ids；
  - unmapped files。
- 将 `useCardsDiffOverlay(model)` 接入真实模型，不再返回空集合。
- 在 Cards 节点 data 中加入 `isDiffChanged` / `isDiffAffected`。
- 为 package / file / symbol 节点增加 changed / affected 高亮样式。
- 开启 diff 后，非 changed / affected 节点自动弱化。
- 新增 `ua-cards-diff-overlay.test.ts`，覆盖路径解析、changed 映射、affected 一跳传播和 unmapped 文件。
- 已部署到 3000，并通过真实浏览器验证。

## 验收结论

已闭环。当前 Diff Overlay 达成 UA 原生 `diff-overlay.json` 的核心前端语义，但真实后端 diff 产物生成仍属于后续任务。

## 后续建议

- 接入后端真实 diff 来源，例如 Git diff / PR diff / analysis run diff。
- 将 `unmappedFiles` 和 impacted relation summary 放进信息面板。
- 为 Diff 模式增加一键导出 Markdown 风险说明，对齐 UA `formatDiffAnalysis`。
