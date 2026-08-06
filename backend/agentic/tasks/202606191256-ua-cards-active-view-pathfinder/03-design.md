# 03 方案设计

## 1. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 只在非 structural 模式隐藏 PathFinder | 最小风险 | Knowledge 仍无法查路径 | 不采用 |
| B | 抽象 path source，支持 structural + knowledge，domain fail closed | 修正主要错误，架构可扩展 | Domain 暂不支持 | 采用 |
| C | 同时重构 DomainGraphCanvas 状态外提并支持 domain path | 功能最完整 | 改动大，需处理 domain drill-in/layout 生命周期 | 后续任务 |

## 2. 最终方案

### 2.1 Path source 抽象

在 `cardsPathFinder.ts` 中新增通用类型：

- `CardsPathNodeOption`
  - `id`
  - `label`
  - `kindLabel`
  - `detail`
  - `accent`
- `CardsPathEdgeOption`
  - `id`
  - `source`
  - `target`
- `CardsPathSource`
  - `mode`
  - `label`
  - `nodes`
  - `edges`
  - `disabledReason?`

并新增 builder：

- `buildStructuralPathSource(nodes, edges, locale)`
- `buildKnowledgePathSource(knowledgeGraph, locale)`
- `buildUnsupportedPathSource(mode, locale)`

### 2.2 Modal 改造

`CardsPathFinderModal` props 从 `nodes/edges` 改为 `source`：

- 下拉选项来自 `source.nodes`。
- 如果 `source.disabledReason` 或可选节点不足 2，则查找按钮禁用。
- 结果步骤渲染通用 label/detail，不再依赖 ReactFlow node data。

### 2.3 GraphView 集成

`CardsGraphView` 根据 `graphViewMode` 构建 path source：

- `structural`: 使用 `viewNodes/viewEdges`。
- `knowledge`: 使用 `knowledgeGraph.nodes/edges`。
- `domain`: 返回 unsupported source，文案说明 Domain PathFinder 要等原生 domain graph/active slice 支持。

`selectedNodeId` 仅在属于当前 source 时作为默认 from node。

### 2.4 高亮边界

- Structural: 保持原本 `pathFinderNodeIds/pathFinderEdgeIds` 高亮。
- Knowledge: `CardsKnowledgeGraphCanvas` 接收 `pathNodeIds/pathEdgeIds`，路径节点增加 `data-path-hit` 与独立样式，路径边复用现有 highlighted edge 语义。
- Domain: 不产生错误结果。

## 3. 实施切片

1. 任务文档与现状确认。
2. `cardsPathFinder.ts` 增加通用类型、builder 与泛型 BFS。
3. `CardsPathFinderModal` 改为消费 `CardsPathSource`。
4. `CardsGraphView` 按 active view 传入 path source。
5. 补中英文 locale 文案。
6. focused tests + build + deploy + smoke。

## 4. 变更点

- `cardsPathFinder.ts`
- `CardsPathFinderModal.tsx`
- `CardsGraphView.tsx`
- `locales.ts`
- `ua-cards-path-finder.test.ts`
- 任务文档

## 5. 接口/数据结构变更

无后端接口变更。前端内部新增 path source 类型。

## 6. 兼容性

- Structural 模式的路径查找结果结构不变。
- Command palette / keyboard shortcut 仍打开同一 modal。
- Domain 不再返回错误 structural 路径，这是有意的 fail-closed 行为。

## 7. 回滚方案

回滚本任务提交即可恢复旧 PathFinder 行为。

## 8. 验证方案

- `npm test -- ua-cards-path-finder.test.ts`
- `npm test -- ua-cards-keyboard-shortcuts.test.tsx`
- `npm run build`
- 部署前端到 3000
- desktop/mobile live smoke
- 真实浏览器检查 Knowledge 模式 PathFinder 候选节点来自 knowledge node id
