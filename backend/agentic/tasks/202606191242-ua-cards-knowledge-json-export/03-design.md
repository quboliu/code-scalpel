# 03 方案设计

## 1. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 重构 active canvas export，统一 PNG/SVG/JSON | 一步到位 | 改动大，涉及多个 ReactFlow provider | 暂缓 |
| B | Knowledge 模式下 Graph JSON 走 `CardsKnowledgeGraph` payload | 直接修正 UA JSON 语义，风险低 | PNG/SVG 后续还要处理 | 采用 |
| C | 新增单独 Knowledge JSON 菜单项，不改 Graph JSON | 兼容最强 | 用户仍可能点错 Graph JSON | 放弃 |

## 2. 最终方案

- 新增 `buildCardsKnowledgeGraphExport(graph, exportedAt)`。
- `CardsExportMenu` 新增 props:
  - `graphViewMode?: CardsGraphViewMode`
  - `knowledgeGraph?: CardsKnowledgeGraph | null`
- `exportGraphJson`:
  - 如果 `graphViewMode === 'knowledge'` 且 `knowledgeGraph.stats.nodes > 0`，导出 `buildCardsKnowledgeGraphExport(knowledgeGraph)`。
  - 否则保持原 structural 当前图导出。
- Header 与 MobileControls 同步传入 `graphViewMode` 和 `knowledgeGraph`。

## 3. 实施切片

1. Export payload builder + 单测。
2. ExportMenu mode-aware JSON 导出。
3. Header/MobileControls/GraphView props 传递。
4. Focused tests + build + deploy + smoke。

## 4. 变更点

- `cardsExportPayloads.ts`
- `CardsExportMenu.tsx`
- `CardsHeader.tsx`
- `CardsMobileControls.tsx`
- `CardsGraphView.tsx`
- `ua-cards-export-menu.test.ts`

## 5. 接口/数据结构变更

- 无后端接口变更。
- 前端导出 JSON 新增 Knowledge 模式 payload 格式。

## 6. 兼容性

- Structural/Domain 模式仍走旧的 visible graph export。
- CSV、overview、onboarding、diff markdown 不变。

## 7. 回滚方案

- 回滚本任务提交即可恢复旧导出行为。

## 8. 验证方案

- `npm test -- ua-cards-export-menu.test.ts`
- `npm run build`
- 部署前端到 3000
- desktop/mobile live smoke
