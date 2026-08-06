# 05 交付总结

本任务完成 Cards Knowledge 模式的 Graph JSON 导出语义修正：当当前视图为 Knowledge 且已加载 `CardsKnowledgeGraph` 时，Export 菜单中的 Graph JSON 会下载 `code-scalpel-cards-knowledge-graph.json`，payload 包含 `kind=knowledge`、project、stats、communities、nodes、edges、tour 等可复用数据，并剔除 `nodeById`、`edgeIdsByNode` 等运行时索引。Structural / Domain 模式继续沿用原有 `code-scalpel-cards-graph.json` 导出逻辑，CSV、overview、onboarding、diff markdown、PNG/SVG 未在本轮改动。

实施范围包括 `cardsExportPayloads.ts` 新增 KnowledgeGraph export builder，`CardsExportMenu.tsx` 按 active view 选择 JSON 导出来源，`CardsHeader.tsx`、`CardsMobileControls.tsx`、`CardsGraphView.tsx` 传递 `graphViewMode` 与 `knowledgeGraph`，以及 `ua-cards-export-menu.test.ts` 增加 payload 单测。验证已完成：`npm test -- ua-cards-export-menu.test.ts` 通过，`npm run build` 通过，前端已通过 `scripts/deploy-frontend-cached.sh` 部署到 3000，桌面与移动端真实浏览器冒烟通过，针对性下载验证确认 JSON 文件为 `kind=knowledge`、节点 `2148`、边 `4593`、无运行时索引，console error 为 `0`。本任务闭环。

后续未完成但已明确边界：Knowledge / Domain 模式下 PNG/SVG 仍未做到 active canvas 导出，应在后续 active-view export completion 切片中处理。
