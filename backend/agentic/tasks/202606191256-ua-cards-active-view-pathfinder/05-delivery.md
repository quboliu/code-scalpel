# 05 交付总结

本任务完成 Cards PathFinder 的 active-view 语义修正。PathFinder modal 现在消费通用 `CardsPathSource`，Structural 模式继续使用当前 structural `viewNodes/viewEdges`，Knowledge 模式使用当前 `CardsKnowledgeGraph.nodes/edges`，Domain 模式在没有原生 domain graph 与 active drill-in slice 外提之前明确禁用，避免继续返回错误的 structural 路径。

实施范围包括：`cardsPathFinder.ts` 新增 `CardsPathSource`、structural/knowledge/unsupported source builder 与泛型 BFS；`CardsPathFinderModal.tsx` 改为展示当前数据源、禁用原因和通用节点选项；`CardsGraphView.tsx` 按 `graphViewMode` 选择数据源并在视图切换时清理旧 PathFinder 状态；`CardsKnowledgeGraphCanvas.tsx` 接收 `pathNodeIds/pathEdgeIds`，Knowledge 路径节点输出 `data-path-hit` 并复用 highlighted edge 语义；`locales.ts` 补齐中英文文案；`ua-cards-pathfinder-feature.test.ts` 覆盖 structural、knowledge、domain unsupported 三类 source。

验证已完成：PathFinder focused tests 7/7 通过，键盘快捷键回归 2/2 通过，`npm run build` 通过，前端已部署到 3000，桌面与移动端真实浏览器冒烟通过。针对性 live 验证确认 Knowledge PathFinder 的 source 为“知识图谱”，路径两端节点 `data-path-hit=true`，有 knowledge edge 高亮；Domain PathFinder 显示“领域图”并禁用 from/select/find。Console error 均为 `0`。本任务闭环。

后续边界：Domain 模式要完整支持路径查找，需要先完成 Native Domain Graph / active slice 外提；这应作为后续独立切片处理。
