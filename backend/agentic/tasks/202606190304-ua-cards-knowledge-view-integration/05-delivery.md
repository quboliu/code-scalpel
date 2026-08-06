# 交付总结

本任务完成 Cards Knowledge 视图正式入口接入。

## 实施内容

- 将 Cards 视图模式类型从旧的 `CardsDomainViewMode` 重命名为 `CardsGraphViewMode`，并扩展为 `structural | domain | knowledge`。
- 桌面 `CardsHeader` 增加「知识 / Knowledge」模式按钮。
- 移动端 `CardsMobileControls` 增加 Knowledge 模式按钮和回调。
- `CardsGraphView` 新增 Knowledge 分支，复用 `buildCardsKnowledgeGraph(model)` 与 `CardsKnowledgeGraphCanvas` 渲染知识图。
- Knowledge 画布点击节点后复用现有 Cards selection/reveal/sidebar 语义；点击空白清除选中。
- 补齐中英文 `locale.common.knowledge` 文案。
- 扩展测试，覆盖桌面和移动端 Knowledge 入口、canvas 渲染、节点点击接回侧栏。

## 验证结果

- 目标 vitest：通过，3 个文件 / 6 个测试。
- TypeScript：通过。
- Lint：通过，仅有仓库既有 warning。
- 生产构建与 3000 部署：通过。
- 真实浏览器验证：通过，Knowledge canvas 渲染 1984 节点 / 4733 边，点击节点能显示侧栏，console error 为 0。

## 闭环结论

本切片已闭环。当前 Knowledge 视图仍是从现有 `CardsGraphModel` 投影生成，下一步应继续做 UA 原生 `knowledge-graph.json` 数据加载、fail-closed adapter，以及将 Knowledge canvas 向 UA 原生 ReactFlow 交互模型靠拢。
